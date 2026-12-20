import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api/response";
import { requireUser } from "@/lib/api/guard";
import { createRiriMcpServer } from "@/lib/mcp/tools";
import type { JsonRpcId, JsonRpcRequest, McpExecutionContext } from "@/lib/mcp/types";

const mcpBodySchema = z.object({}).passthrough();
const jsonRpcIdSchema = z.union([z.string(), z.number(), z.null()]);
const mcpRequestSchema = z.object({
  jsonrpc: z.unknown().optional(),
  id: z.unknown().optional(),
  method: z.unknown().optional(),
  params: z.unknown().optional(),
  context: z.unknown().optional(),
}).passthrough();
const executionContextSchema = z.record(z.string(), z.unknown());

function jsonRpcError(id: JsonRpcId, code: number, message: string, status = 200) {
  return NextResponse.json(
    { jsonrpc: "2.0", id, error: { code, message } },
    { status },
  );
}

export async function GET() {
  if (!(await requireUser())) {
    return apiError("UNAUTHENTICATED", "請先登入。", 401);
  }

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
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch (error) {
    return jsonRpcError(
      null,
      -32700,
      error instanceof Error ? error.message : "Parse error",
      400,
    );
  }

  const outerBody = mcpBodySchema.safeParse(rawBody);
  const parsed = outerBody.success ? mcpRequestSchema.safeParse(outerBody.data) : null;
  const parsedId =
    parsed?.success && parsed.data.id !== undefined
      ? jsonRpcIdSchema.safeParse(parsed.data.id)
      : undefined;
  const responseId = parsedId?.success ? parsedId.data : null;

  if (!(await requireUser())) {
    return jsonRpcError(responseId, -32001, "UNAUTHENTICATED", 401);
  }

  if (!parsed?.success || (parsedId && !parsedId.success)) {
    return jsonRpcError(null, -32600, "Invalid Request");
  }

  const { jsonrpc, method, params, context } = parsed.data;
  if (jsonrpc !== "2.0" || typeof method !== "string") {
    return jsonRpcError(responseId, -32600, "Invalid Request");
  }

  const requestId = parsed.data.id === undefined ? undefined : (parsed.data.id as JsonRpcId);
  const rpc = {
    jsonrpc: "2.0",
    ...(requestId === undefined ? {} : { id: requestId }),
    method,
    ...(params === undefined ? {} : { params }),
  } as JsonRpcRequest;
  const contextResult = executionContextSchema.safeParse(context);
  const executionContext = contextResult.success
    ? (contextResult.data as McpExecutionContext)
    : {};

  try {
    const server = createRiriMcpServer();
    const response = await server.handleJsonRpc(rpc, executionContext);
    return NextResponse.json(response);
  } catch (error) {
    return jsonRpcError(
      responseId,
      -32700,
      error instanceof Error ? error.message : "Parse error",
      400,
    );
  }
}
