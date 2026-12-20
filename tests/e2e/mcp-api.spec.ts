import { expect, test } from "@playwright/test";

test("AC-5.2-1 GET /api/mcp returns the live server metadata and tool catalogue", async ({ request }) => {
  const response = await request.get("/api/mcp", {
    headers: { cookie: "riri-e2e-session=playwright" },
  });

  expect(response.status()).toBe(200);
  const body = await response.json();

  expect(body).toMatchObject({
    ok: true,
    protocolVersion: "2024-11-05",
    serverInfo: { name: "riri-schedule-mcp", version: "1.0.0" },
  });
  expect(body.toolsCount).toBeGreaterThan(0);
  expect(body.tools.map((tool: { name: string }) => tool.name)).toContain("list_events");
});

test("AC-5.2-2 JSON-RPC initialize, tools/list, and tools/call use the running Next API", async ({ request }) => {
  const initialize = await request.post("/api/mcp", {
    headers: { cookie: "riri-e2e-session=playwright" },
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "playwright-e2e", version: "1.0.0" },
      },
    },
  });
  expect(initialize.status()).toBe(200);
  expect(await initialize.json()).toMatchObject({
    jsonrpc: "2.0",
    id: 1,
    result: {
      protocolVersion: "2024-11-05",
      serverInfo: { name: "riri-schedule-mcp", version: "1.0.0" },
    },
  });

  const list = await request.post("/api/mcp", {
    headers: { cookie: "riri-e2e-session=playwright" },
    data: { jsonrpc: "2.0", id: 2, method: "tools/list" },
  });
  expect(list.status()).toBe(200);
  const listBody = await list.json();
  expect(listBody.result.tools.map((tool: { name: string }) => tool.name)).toContain("list_events");

  // Exercise the actual HTTP route and MCP handler with a deterministic request context.
  const call = await request.post("/api/mcp", {
    headers: { cookie: "riri-e2e-session=playwright" },
    data: {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "list_events",
        arguments: { dateKeys: ["2026-12-15"], keyword: "專題" },
      },
      context: {
        events: [
          {
            id: "e2e-event-1",
            title: "資料庫專題討論",
            date: "2026-12-15",
            start: 10,
            end: 11,
            category: "學習",
          },
          {
            id: "e2e-event-2",
            title: "不符合關鍵字的行程",
            date: "2026-12-15",
            start: 13,
            end: 14,
            category: "工作",
          },
        ],
      },
    },
  });

  expect(call.status()).toBe(200);
  const callBody = await call.json();
  expect(callBody).toMatchObject({ jsonrpc: "2.0", id: 3 });
  expect(callBody.result.structuredContent.events).toEqual([
    {
      id: "e2e-event-1",
      title: "資料庫專題討論",
      date: "2026-12-15",
      start: 10,
      end: 11,
      category: "學習",
    },
  ]);
});

test("AC-5.2-3 invalid JSON-RPC requests return a protocol error", async ({ request }) => {
  const response = await request.post("/api/mcp", {
    headers: { cookie: "riri-e2e-session=playwright" },
    data: { jsonrpc: "1.0", id: 4, method: "tools/list" },
  });

  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({
    jsonrpc: "2.0",
    id: 4,
    error: { code: -32600, message: "Invalid Request" },
  });
});

test("AC-5.2-3 malformed JSON keeps the HTTP 400 JSON-RPC parse error", async ({ request }) => {
  const response = await request.post("/api/mcp", {
    headers: {
      cookie: "riri-e2e-session=playwright",
      "content-type": "application/json",
    },
    data: Buffer.from("{"),
  });

  expect(response.status()).toBe(400);
  expect(await response.json()).toMatchObject({
    jsonrpc: "2.0",
    id: null,
    error: { code: -32700 },
  });
});

test("AC-5.2-4 unauthenticated GET /api/mcp returns an UNAUTHENTICATED envelope", async ({ request }) => {
  const response = await request.get("/api/mcp");

  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({
    success: false,
    error: {
      code: "UNAUTHENTICATED",
      message: expect.stringMatching(/\S+/),
    },
  });
});

test("AC-5.2-4 unauthenticated POST /api/mcp returns the JSON-RPC authentication error", async ({ request }) => {
  const response = await request.post("/api/mcp", {
    data: { jsonrpc: "2.0", id: 5, method: "tools/list" },
  });

  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({
    jsonrpc: "2.0",
    id: 5,
    error: { code: -32001, message: "UNAUTHENTICATED" },
  });
});

test("AC-5.2-4 unauthenticated POST /api/ai/butler returns an UNAUTHENTICATED envelope", async ({ request }) => {
  const response = await request.post("/api/ai/butler", {
    data: { message: "測試登入保護" },
  });

  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({
    success: false,
    error: {
      code: "UNAUTHENTICATED",
      message: expect.stringMatching(/\S+/),
    },
  });
});

test("AC-5.2-4 unauthenticated POST /api/mcp/proxy returns an UNAUTHENTICATED envelope", async ({ request }) => {
  const response = await request.post("/api/mcp/proxy", {
    data: { action: "test", server: {} },
  });

  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({
    success: false,
    error: {
      code: "UNAUTHENTICATED",
      message: expect.stringMatching(/\S+/),
    },
  });
});

test("AC-5.2-5 invalid /api/ai/butler request bodies return VALIDATION_ERROR", async ({ request }) => {
  const response = await request.post("/api/ai/butler", {
    headers: { cookie: "riri-e2e-session=playwright" },
    data: { message: 42 },
  });

  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({
    success: false,
    error: {
      code: "VALIDATION_ERROR",
      message: expect.stringMatching(/\S+/),
    },
  });
});

test("AC-5.2-5 invalid /api/mcp/proxy request bodies return VALIDATION_ERROR", async ({ request }) => {
  const response = await request.post("/api/mcp/proxy", {
    headers: { cookie: "riri-e2e-session=playwright" },
    data: { action: "unknown", server: {} },
  });

  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({
    success: false,
    error: {
      code: "VALIDATION_ERROR",
      message: expect.stringMatching(/\S+/),
    },
  });
});

test("AC-5.2-4 POST /api/mcp/demo remains publicly accessible without a cookie", async ({ request }) => {
  const response = await request.post("/api/mcp/demo", {
    data: { jsonrpc: "2.0", id: 6, method: "initialize" },
  });

  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({
    jsonrpc: "2.0",
    id: 6,
    result: { protocolVersion: "2024-11-05" },
  });
});
