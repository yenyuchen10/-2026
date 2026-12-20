import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildQualifiedToolMap,
  runGeminiButlerLoop,
  sanitizeGeminiParameters,
} from "../../lib/ai-gemini";
import { DEFAULT_AI_PERSONA } from "../../lib/ai-persona";
import {
  callExternalMcpViaProxy,
  parseSseEvents,
  validateExternalMcpUrl,
} from "../../lib/mcp/external";
import type { ExternalMcpServerConfig, McpToolDefinition } from "../../lib/mcp/types";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("External MCP Client & Gemini Tool Calling", () => {
  it("reads Envelope error messages from the MCP proxy API", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(
        JSON.stringify({
          success: false,
          error: { code: "UNAUTHENTICATED", message: "請先登入。" },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      )),
    );

    await expect(callExternalMcpViaProxy({
      action: "test",
      server: {
        id: "server-1",
        name: "Test server",
        url: "https://example.com/mcp",
        transport: "http",
        enabled: true,
        requireConfirmation: false,
        createdAt: "",
        updatedAt: "",
      },
    })).rejects.toThrow("請先登入。");
  });

  it("validates http and https MCP URLs and rejects unsafe schemes", () => {
    expect(validateExternalMcpUrl("https://mcp.example.com/sse").ok).toBe(true);
    expect(validateExternalMcpUrl("http://localhost:3001/mcp").ok).toBe(true);
    expect(validateExternalMcpUrl("javascript:alert(1)").ok).toBe(false);
    expect(validateExternalMcpUrl("").ok).toBe(false);
  });

  it("parses SSE endpoint and message events", () => {
    const raw = [
      "event: endpoint",
      "data: /messages?sessionId=abc",
      "",
      "event: message",
      'data: {"jsonrpc":"2.0","id":1,"result":{"tools":[]}}',
      "",
    ].join("\n");

    const events = parseSseEvents(raw);
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({ event: "endpoint", data: "/messages?sessionId=abc" });
    expect(events[1].event).toBe("message");
    expect(JSON.parse(events[1].data)).toMatchObject({ jsonrpc: "2.0", id: 1 });
  });

  it("sanitizes tool schema and namespaces enabled external tools", () => {
    const builtin: McpToolDefinition[] = [
      {
        name: "get_current_date",
        description: "Get today",
        inputSchema: { type: "object", properties: {} },
      },
    ];
    const enabledServer: ExternalMcpServerConfig = {
      id: "srv-1",
      name: "Weather",
      url: "https://weather.example.com/mcp",
      transport: "http",
      enabled: true,
      requireConfirmation: false,
      createdAt: "2026-12-10T00:00:00Z",
      updatedAt: "2026-12-10T00:00:00Z",
    };
    const disabledServer: ExternalMcpServerConfig = {
      ...enabledServer,
      id: "srv-2",
      name: "Disabled",
      enabled: false,
    };

    const extTool: McpToolDefinition = {
      name: "get_forecast",
      description: "Fetch forecast",
      inputSchema: {
        type: "object",
        properties: {
          city: { type: "string", description: "City name", default: "Taipei" },
        },
        required: ["city"],
      },
    };

    const sanitized = sanitizeGeminiParameters(extTool);
    expect((sanitized.properties as Record<string, Record<string, unknown>>).city.default).toBeUndefined();
    expect(sanitized.required).toEqual(["city"]);

    const map = buildQualifiedToolMap(builtin, [
      { server: enabledServer, tools: [extTool] },
      { server: disabledServer, tools: [extTool] },
    ]);

    expect(map.has("get_current_date")).toBe(true);
    expect(map.has("ext_0_get_forecast")).toBe(true);
    expect(map.has("ext_1_get_forecast")).toBe(false);
  });

  it("returns fallback mode when no Gemini API key is configured", async () => {
    const previousKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const result = await runGeminiButlerLoop({
        message: "幫我安排明天讀書",
        persona: DEFAULT_AI_PERSONA,
        planMode: "chill",
        context: {},
        externalServers: [],
      });
      expect(result.mode).toBe("fallback");
    } finally {
      if (previousKey !== undefined) {
        process.env.GEMINI_API_KEY = previousKey;
      }
    }
  });
});
