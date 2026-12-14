import { NextResponse } from "next/server";
import { createRiriMcpServer } from "@/lib/mcp/tools";
import type { JsonRpcRequest, McpExecutionContext } from "@/lib/mcp/types";

export async function GET() {
  const server = createRiriMcpServer();
  const { tools } = server.listTools();
  return NextResponse.json({
    ok: true,
    protocolVersion: "2024-11-05",
    serverInfo: { name: "riri-schedule-mcp", version: "1.0.0" },
    toolsCount: tools.length,
    tools: tools.map((t) => ({ name: t.name, description: t.description })),
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as JsonRpcRequest & { context?: McpExecutionContext };
    const { context, ...rpc } = body;
    const server = createRiriMcpServer();
    const response = await server.handleJsonRpc(rpc, context ?? {});
    return NextResponse.json(response);
  } catch (error) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32700,
          message: error instanceof Error ? error.message : "Parse error",
        },
      },
      { status: 400 },
    );
  }
}
