import type {
  ExternalMcpServerConfig,
  JsonRpcRequest,
  JsonRpcResponse,
  McpExecutionRecord,
  McpToolCallResult,
  McpToolDefinition,
} from "./types";
import { z } from "zod";

const LOCAL_STORAGE_KEY = "riri-external-mcp-servers-v1";
const REQUEST_TIMEOUT_MS = 15_000;
const proxyErrorBodySchema = z.object({
  error: z.union([
    z.string(),
    z.object({ message: z.string() }).passthrough(),
  ]).optional(),
}).passthrough();

function getProxyErrorMessage(payload: unknown): string | undefined {
  const parsed = proxyErrorBodySchema.safeParse(payload);
  if (!parsed.success || parsed.data.error === undefined) return undefined;
  return typeof parsed.data.error === "string"
    ? parsed.data.error
    : parsed.data.error.message;
}

export function validateExternalMcpUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: "請輸入 MCP Server 的 URL" };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, error: "僅支援 http:// 或 https:// 協定的 MCP Server" };
    }
    return { ok: true, url: parsed };
  } catch {
    return { ok: false, error: "MCP Server URL 格式不正確" };
  }
}

export function parseSseEvents(rawText: string): Array<{ event: string; data: string }> {
  const events: Array<{ event: string; data: string }> = [];
  const blocks = rawText.replace(/\r\n/g, "\n").split("\n\n");
  for (const block of blocks) {
    if (!block.trim()) continue;
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith(":")) continue;
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length > 0) {
      events.push({ event: eventName, data: dataLines.join("\n") });
    }
  }
  return events;
}

function buildRpcHeaders(customHeaders?: Record<string, string>, sessionId?: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    ...customHeaders,
  };
  if (sessionId) {
    headers["Mcp-Session-Id"] = sessionId;
  }
  return headers;
}

async function sendStreamableHttpRpc(
  server: ExternalMcpServerConfig,
  rpc: JsonRpcRequest,
  sessionId?: string,
): Promise<{ response: JsonRpcResponse; sessionId?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(server.url, {
      method: "POST",
      headers: buildRpcHeaders(server.headers, sessionId),
      body: JSON.stringify(rpc),
      signal: controller.signal,
    });

    const nextSessionId = res.headers.get("mcp-session-id") ?? res.headers.get("Mcp-Session-Id") ?? sessionId;
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status}${errText ? `: ${errText.slice(0, 180)}` : ""}`);
    }

    const contentType = res.headers.get("content-type") ?? "";
    if (contentType.includes("text/event-stream")) {
      const raw = await res.text();
      const events = parseSseEvents(raw);
      for (const evt of events) {
        try {
          const parsed = JSON.parse(evt.data) as JsonRpcResponse;
          if (parsed && (parsed.id === rpc.id || parsed.result !== undefined || parsed.error !== undefined)) {
            return { response: parsed, sessionId: nextSessionId };
          }
        } catch {
          // Ignore non-JSON SSE keepalive/comment payloads
        }
      }
      throw new Error("SSE 回應中找不到有效的 JSON-RPC 結果");
    }

    const json = (await res.json()) as JsonRpcResponse;
    return { response: json, sessionId: nextSessionId };
  } finally {
    clearTimeout(timer);
  }
}

async function sendLegacySseRpc(
  server: ExternalMcpServerConfig,
  requests: JsonRpcRequest[],
): Promise<JsonRpcResponse[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const sseRes = await fetch(server.url, {
      method: "GET",
      headers: {
        Accept: "text/event-stream",
        ...server.headers,
      },
      signal: controller.signal,
    });

    if (!sseRes.ok || !sseRes.body) {
      throw new Error(`無法建立 SSE 連線（HTTP ${sseRes.status}）`);
    }

    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let postUrl: string | null = null;
    const responses = new Map<string | number, JsonRpcResponse>();
    let posted = false;

    while (responses.size < requests.length) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const normalized = buffer.replace(/\r\n/g, "\n");
      const lastBoundary = normalized.lastIndexOf("\n\n");
      if (lastBoundary === -1) continue;

      const completeChunk = normalized.slice(0, lastBoundary);
      buffer = normalized.slice(lastBoundary + 2);

      for (const evt of parseSseEvents(completeChunk)) {
        if (evt.event === "endpoint" && !postUrl) {
          postUrl = new URL(evt.data.trim(), server.url).toString();
        } else if (evt.event === "message") {
          try {
            const parsed = JSON.parse(evt.data) as JsonRpcResponse;
            if (parsed.id !== null && parsed.id !== undefined) {
              responses.set(parsed.id, parsed);
            }
          } catch {
            // Ignore malformed SSE message
          }
        }
      }

      if (postUrl && !posted) {
        posted = true;
        for (const req of requests) {
          const postRes = await fetch(postUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...server.headers,
            },
            body: JSON.stringify(req),
            signal: controller.signal,
          });
          if (!postRes.ok) {
            throw new Error(`SSE POST 失敗（HTTP ${postRes.status}）`);
          }
        }
      }
    }

    await reader.cancel().catch(() => {});

    if (!postUrl) {
      throw new Error("SSE 伺服器未回傳 endpoint 事件");
    }

    return requests.map((req) => {
      const matched = req.id !== null ? responses.get(req.id) : undefined;
      if (!matched) {
        throw new Error(`SSE 回應逾時：未收到請求 ${String(req.id)} 的結果`);
      }
      return matched;
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function executeExternalMcpAction(params: {
  action: "test" | "listTools" | "callTool";
  server: ExternalMcpServerConfig;
  toolName?: string;
  arguments?: Record<string, unknown>;
}): Promise<{
  serverInfo?: { name: string; version: string };
  tools?: McpToolDefinition[];
  result?: McpToolCallResult;
  durationMs: number;
}> {
  const { action, server, toolName, arguments: toolArgs } = params;
  const check = validateExternalMcpUrl(server.url);
  if (!check.ok) {
    throw new Error(check.error);
  }

  const startedAt = Date.now();

  if (server.transport === "sse") {
    const rpcList: JsonRpcRequest[] = [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "riri-schedule", version: "1.0.0" },
        },
      },
    ];

    if (action === "test" || action === "listTools") {
      rpcList.push({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    } else if (action === "callTool") {
      if (!toolName) throw new Error("缺少 toolName");
      rpcList.push({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: toolName, arguments: toolArgs ?? {} },
      });
    }

    const resList = await sendLegacySseRpc(server, rpcList);
    const initRes = resList[0];
    if (initRes.error) throw new Error(initRes.error.message);
    const secondRes = resList[1];
    if (secondRes?.error) throw new Error(secondRes.error.message);

    const initResult = (initRes.result ?? {}) as { serverInfo?: { name: string; version: string } };
    if (action === "callTool") {
      return {
        serverInfo: initResult.serverInfo,
        result: (secondRes?.result ?? { content: [] }) as McpToolCallResult,
        durationMs: Math.max(0, Date.now() - startedAt),
      };
    }

    const toolsResult = (secondRes?.result ?? { tools: [] }) as { tools?: McpToolDefinition[] };
    return {
      serverInfo: initResult.serverInfo,
      tools: toolsResult.tools ?? [],
      durationMs: Math.max(0, Date.now() - startedAt),
    };
  }

  // Streamable HTTP transport
  const init = await sendStreamableHttpRpc(
    server,
    {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "riri-schedule", version: "1.0.0" },
      },
    },
    undefined,
  );
  if (init.response.error) {
    throw new Error(init.response.error.message);
  }
  const sessionId = init.sessionId;
  const serverInfo = ((init.response.result ?? {}) as { serverInfo?: { name: string; version: string } }).serverInfo;

  if (action === "callTool") {
    if (!toolName) throw new Error("缺少 toolName");
    const callRes = await sendStreamableHttpRpc(
      server,
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: toolName, arguments: toolArgs ?? {} },
      },
      sessionId,
    );
    if (callRes.response.error) {
      throw new Error(callRes.response.error.message);
    }
    return {
      serverInfo,
      result: (callRes.response.result ?? { content: [] }) as McpToolCallResult,
      durationMs: Math.max(0, Date.now() - startedAt),
    };
  }

  const listRes = await sendStreamableHttpRpc(
    server,
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
    sessionId,
  );
  if (listRes.response.error) {
    throw new Error(listRes.response.error.message);
  }
  const tools = ((listRes.response.result ?? {}) as { tools?: McpToolDefinition[] }).tools ?? [];
  return {
    serverInfo,
    tools,
    durationMs: Math.max(0, Date.now() - startedAt),
  };
}

export async function callExternalMcpViaProxy(params: {
  action: "test" | "listTools" | "callTool";
  server: ExternalMcpServerConfig;
  toolName?: string;
  arguments?: Record<string, unknown>;
}): Promise<{
  serverInfo?: { name: string; version: string };
  tools?: McpToolDefinition[];
  result?: McpToolCallResult;
  durationMs: number;
}> {
  const res = await fetch("/api/mcp/proxy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  let responseBody: unknown;
  try {
    responseBody = await res.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }

  const payload = (
    typeof responseBody === "object" && responseBody !== null
      ? responseBody
      : {}
  ) as {
    ok?: boolean;
    error?: string | { message: string };
    serverInfo?: { name: string; version: string };
    tools?: McpToolDefinition[];
    result?: McpToolCallResult;
    durationMs?: number;
  };
  if (!res.ok || !payload.ok) {
    throw new Error(getProxyErrorMessage(responseBody) ?? `MCP Proxy 請求失敗（HTTP ${res.status}）`);
  }
  return {
    serverInfo: payload.serverInfo,
    tools: payload.tools,
    result: payload.result,
    durationMs: payload.durationMs ?? 0,
  };
}

export function buildExternalExecutionRecord(params: {
  server: ExternalMcpServerConfig;
  toolName: string;
  arguments: Record<string, unknown>;
  result: McpToolCallResult;
  durationMs: number;
}): McpExecutionRecord {
  const now = Date.now();
  return {
    id: `ext-mcp-${now}-${Math.random().toString(36).slice(2, 7)}`,
    toolName: params.toolName,
    arguments: params.arguments,
    result: params.result,
    isError: Boolean(params.result.isError),
    durationMs: params.durationMs,
    timestamp: new Date(now).toISOString(),
    serverId: params.server.id,
    serverName: params.server.name,
    source: "external",
  };
}

export function loadLocalExternalMcpServers(): ExternalMcpServerConfig[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExternalMcpServerConfig[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalExternalMcpServers(servers: ExternalMcpServerConfig[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(servers));
  } catch {
    // Ignore storage quota errors
  }
}
