import type { McpServer } from "./server";
import type {
  JsonRpcRequest,
  JsonRpcResponse,
  McpExecutionContext,
  McpExecutionRecord,
  McpToolCallResult,
  McpToolDefinition,
} from "./types";
import { z } from "zod";

const httpErrorBodySchema = z.object({
  error: z.object({
    code: z.union([z.number(), z.string()]).optional(),
    message: z.string(),
  }).passthrough(),
}).passthrough();

export interface McpTransport {
  request(rpc: JsonRpcRequest): Promise<JsonRpcResponse>;
}

export class InProcessMcpTransport implements McpTransport {
  constructor(
    private readonly server: McpServer,
    private readonly getContext: () => McpExecutionContext = () => ({}),
  ) {}

  async request(rpc: JsonRpcRequest): Promise<JsonRpcResponse> {
    return this.server.handleJsonRpc(rpc, this.getContext());
  }
}

export class HttpMcpTransport implements McpTransport {
  constructor(
    private readonly endpoint = "/api/mcp",
    private readonly getContext?: () => McpExecutionContext,
  ) {}

  async request(rpc: JsonRpcRequest): Promise<JsonRpcResponse> {
    const context = this.getContext ? this.getContext() : undefined;
    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(context ? { ...rpc, context } : rpc),
    });
    if (!response.ok) {
      let responseBody: unknown;
      try {
        responseBody = await response.json();
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }

      const parsedError = httpErrorBodySchema.safeParse(responseBody);
      if (parsedError.success) {
        const code = parsedError.data.error.code ?? response.status;
        throw new Error(`MCP error (${code}): ${parsedError.data.error.message}`);
      }
      throw new Error(`MCP HTTP error: ${response.status}`);
    }
    return (await response.json()) as JsonRpcResponse;
  }
}

export class McpClient {
  private nextId = 1;
  private cachedTools: McpToolDefinition[] | null = null;

  constructor(private readonly transport: McpTransport) {}

  private async send<T>(method: string, params?: Record<string, unknown>): Promise<T> {
    const id = this.nextId++;
    const response = await this.transport.request({
      jsonrpc: "2.0",
      id,
      method,
      params,
    });
    if (response.error) {
      throw new Error(`MCP error (${response.error.code}): ${response.error.message}`);
    }
    return response.result as T;
  }

  async initialize() {
    return this.send<{
      protocolVersion: string;
      capabilities: Record<string, unknown>;
      serverInfo: { name: string; version: string };
    }>("initialize");
  }

  async listTools(forceRefresh = false): Promise<McpToolDefinition[]> {
    if (!forceRefresh && this.cachedTools) {
      return this.cachedTools;
    }
    const res = await this.send<{ tools: McpToolDefinition[] }>("tools/list");
    this.cachedTools = res.tools;
    return res.tools;
  }

  async callTool(
    name: string,
    args: Record<string, unknown> = {},
  ): Promise<{ result: McpToolCallResult; record: McpExecutionRecord }> {
    const startedAt = Date.now();
    const result = await this.send<McpToolCallResult>("tools/call", {
      name,
      arguments: args,
    });
    const durationMs = Math.max(0, Date.now() - startedAt);
    const record: McpExecutionRecord = {
      id: `mcp-${startedAt}-${Math.random().toString(36).slice(2, 7)}`,
      toolName: name,
      arguments: args,
      result,
      isError: Boolean(result.isError),
      durationMs,
      timestamp: new Date(startedAt).toISOString(),
    };
    return { result, record };
  }
}
