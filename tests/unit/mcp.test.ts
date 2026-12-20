import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpMcpTransport, InProcessMcpTransport, McpClient } from "../../lib/mcp/client";
import { createRiriMcpServer } from "../../lib/mcp/tools";
import type { StudySession } from "../../lib/study-plan";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MCP Core (Server, Client, tools/list, tools/call)", () => {
  it("reports JSON-RPC HTTP authentication error details", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          error: { code: -32001, message: "UNAUTHENTICATED" },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      )),
    );
    const transport = new HttpMcpTransport();

    await expect(transport.request({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
    })).rejects.toThrow("MCP error (-32001): UNAUTHENTICATED");
  });

  it("lists all registered Riri Schedule MCP tools via tools/list", async () => {
    const server = createRiriMcpServer();
    const client = new McpClient(new InProcessMcpTransport(server));

    const init = await client.initialize();
    expect(init.serverInfo.name).toBe("riri-schedule-mcp");

    const tools = await client.listTools();
    const names = tools.map((tool) => tool.name);
    expect(names).toContain("create_study_plan");
    expect(names).toContain("modify_study_session");
    expect(names).toContain("check_entertainment_allowed");
    expect(names).toContain("analyze_study_progress");
    expect(names).toContain("schedule_tasks");
    expect(names).toContain("find_available_slots");
    expect(names).toContain("find_events_to_delete");
    expect(names).toContain("get_current_date");
  });

  it("executes create_study_plan via tools/call and records execution metadata", async () => {
    const now = new Date(2026, 11, 9, 10, 0); // 2026-12-09 10:00
    const server = createRiriMcpServer();
    const client = new McpClient(
      new InProcessMcpTransport(server, () => ({
        now,
        busyByDate: { "2026-12-10": [{ start: 8, end: 18 }] },
      })),
    );

    const { result, record } = await client.callTool("create_study_plan", {
      subject: "作業系統",
      examDateKey: "2026-12-18",
      chapterCount: 8,
      mode: "chill",
    });

    expect(result.isError).toBeUndefined();
    expect(record.toolName).toBe("create_study_plan");
    expect(record.isError).toBe(false);
    expect(record.arguments).toMatchObject({
      subject: "作業系統",
      examDateKey: "2026-12-18",
      chapterCount: 8,
      mode: "chill",
    });

    const sessions = result.structuredContent?.sessions as StudySession[];
    expect(sessions).toHaveLength(9); // 8 chapters + 總複習
    expect(sessions.every((s) => s.locked === true)).toBe(true);
    expect(sessions.every((s) => s.dateKey < "2026-12-18")).toBe(true);
  });

  it("enforces lock confirmation on modify_study_session", async () => {
    const lockedSession: StudySession = {
      id: "study-1",
      title: "作業系統：第 1 章",
      category: "學習",
      dateKey: "2026-12-11",
      start: 10,
      end: 12,
      locked: true,
    };

    const server = createRiriMcpServer();
    const client = new McpClient(
      new InProcessMcpTransport(server, () => ({
        studySessions: [lockedSession],
      })),
    );

    const denied = await client.callTool("modify_study_session", {
      sessionId: "study-1",
      dateKey: "2026-12-12",
      start: 14,
      end: 16,
      examDateKey: "2026-12-18",
      userConfirmed: false,
    });
    expect(denied.result.isError).toBe(true);
    expect(denied.result.content[0].text).toContain("鎖定");

    const allowed = await client.callTool("modify_study_session", {
      sessionId: "study-1",
      dateKey: "2026-12-12",
      start: 14,
      end: 16,
      examDateKey: "2026-12-18",
      userConfirmed: true,
    });
    expect(allowed.result.isError).toBeUndefined();
    const updated = allowed.result.structuredContent?.sessions as StudySession[];
    expect(updated[0].dateKey).toBe("2026-12-12");
  });

  it("returns JSON-RPC -32601 for unknown methods and isError for unknown tools", async () => {
    const server = createRiriMcpServer();
    const rpc = await server.handleJsonRpc({
      jsonrpc: "2.0",
      id: 99,
      method: "unknown/method",
    });
    expect(rpc.error?.code).toBe(-32601);

    const client = new McpClient(new InProcessMcpTransport(server));
    const unknownTool = await client.callTool("non_existent_tool", {});
    expect(unknownTool.result.isError).toBe(true);
  });

  it("supports ping, notifications/initialized, and validates required tool arguments", async () => {
    const server = createRiriMcpServer();
    const pingRes = await server.handleJsonRpc({ jsonrpc: "2.0", id: 1, method: "ping" });
    expect(pingRes.error).toBeUndefined();
    expect(pingRes.result).toEqual({});

    const initNotif = await server.handleJsonRpc({
      jsonrpc: "2.0",
      id: null,
      method: "notifications/initialized",
    });
    expect(initNotif.error).toBeUndefined();

    const missingArgs = await server.callTool("create_study_plan", { subject: "作業系統" });
    expect(missingArgs.isError).toBe(true);
    expect(missingArgs.content[0].text).toContain("examDateKey");
  });
});
