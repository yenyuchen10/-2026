import { NextResponse } from "next/server";
import { executeExternalMcpAction } from "@/lib/mcp/external";
import type { ExternalMcpServerConfig } from "@/lib/mcp/types";

type ProxyRequestBody = {
  action?: "test" | "listTools" | "callTool";
  server?: ExternalMcpServerConfig;
  toolName?: string;
  arguments?: Record<string, unknown>;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ProxyRequestBody;
    if (!body.action || !body.server) {
      return NextResponse.json(
        { ok: false, error: "缺少必要參數 action 或 server" },
        { status: 400 },
      );
    }

    const output = await executeExternalMcpAction({
      action: body.action,
      server: body.server,
      toolName: body.toolName,
      arguments: body.arguments,
    });

    return NextResponse.json({ ok: true, ...output });
  } catch (error) {
    const message = error instanceof Error ? error.message : "外部 MCP 連線失敗";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
