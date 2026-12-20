import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api/response";
import { parseJsonBody, requireUser } from "@/lib/api/guard";
import { executeExternalMcpAction } from "@/lib/mcp/external";
import type { ExternalMcpServerConfig } from "@/lib/mcp/types";

const externalServerSchema = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  url: z.string().refine((value) => {
    try {
      const url = new URL(value.trim());
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "MCP Server URL 格式不正確"),
  transport: z.string().optional().transform((value) => value === "sse" ? "sse" : "http"),
  headers: z.record(z.string(), z.string()).optional(),
  enabled: z.boolean().optional(),
  requireConfirmation: z.boolean().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
}).passthrough();

const proxyBodySchema = z.object({
  action: z.enum(["test", "listTools", "callTool"]),
  server: externalServerSchema,
  toolName: z.string().optional(),
  arguments: z.record(z.string(), z.unknown()).optional(),
}).passthrough().superRefine((body, context) => {
  if (body.action === "callTool" && !body.toolName) {
    context.addIssue({
      code: "custom",
      path: ["toolName"],
      message: "呼叫工具時必須提供 toolName。",
    });
  }
});

export async function POST(request: Request) {
  if (!(await requireUser())) {
    return apiError("UNAUTHENTICATED", "請先登入。", 401);
  }

  const parsed = await parseJsonBody(request, proxyBodySchema);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const server: ExternalMcpServerConfig = {
    id: body.server.id ?? "",
    name: body.server.name ?? "",
    url: body.server.url,
    transport: body.server.transport,
    headers: body.server.headers,
    enabled: body.server.enabled ?? true,
    requireConfirmation: body.server.requireConfirmation ?? false,
    createdAt: body.server.createdAt ?? "",
    updatedAt: body.server.updatedAt ?? "",
  };

  try {
    const output = await executeExternalMcpAction({
      action: body.action,
      server,
      toolName: body.toolName,
      arguments: body.arguments,
    });

    return NextResponse.json({ ok: true, ...output });
  } catch (error) {
    const message = error instanceof Error ? error.message : "外部 MCP 連線失敗";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
