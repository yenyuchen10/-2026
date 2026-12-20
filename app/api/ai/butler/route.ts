import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api/response";
import { parseJsonBody, requireUser } from "@/lib/api/guard";
import {
  runGeminiButlerLoop,
  type ExternalServerWithTools,
} from "@/lib/ai-gemini";
import { DEFAULT_AI_PERSONA, normalizePersona, type AiPersona, type PersonaTone } from "@/lib/ai-persona";
import type { McpExecutionContext, McpScheduleEvent, JsonSchemaProperty, McpToolDefinition } from "@/lib/mcp/types";
import type { BusyByDate, PlanMode, StudySession } from "@/lib/study-plan";

const timeRangeSchema = z.object({
  start: z.number(),
  end: z.number(),
}).passthrough();

const scheduleEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  date: z.string(),
  start: z.number(),
  end: z.number(),
  category: z.string().optional(),
  group: z.boolean().optional(),
  masked: z.boolean().optional(),
  locked: z.boolean().optional(),
}).passthrough();

const studySessionSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.literal("學習"),
  dateKey: z.string(),
  start: z.number(),
  end: z.number(),
  locked: z.boolean(),
}).passthrough();

const executionContextSchema = z.object({
  nowIso: z.string().refine((value) => !Number.isNaN(Date.parse(value))).optional(),
  viewDateKeys: z.array(z.string()).optional(),
  categoryNames: z.array(z.string()).optional(),
  busyByDate: z.record(z.string(), z.array(timeRangeSchema)).optional(),
  events: z.array(scheduleEventSchema).optional(),
  studySessions: z.array(studySessionSchema).optional(),
  completedStudyIds: z.array(z.string()).optional(),
}).passthrough();

const jsonSchemaPropertySchema: z.ZodType<JsonSchemaProperty> = z.lazy(() =>
  z.object({
    type: z.enum(["string", "number", "integer", "boolean", "array", "object"]),
    description: z.string().optional(),
    enum: z.array(z.string()).optional(),
    items: jsonSchemaPropertySchema.optional(),
    default: z.unknown().optional(),
  }).passthrough(),
);

const toolDefinitionSchema: z.ZodType<McpToolDefinition> = z.object({
  name: z.string(),
  description: z.string(),
  inputSchema: z.object({
    type: z.literal("object"),
    properties: z.record(z.string(), jsonSchemaPropertySchema),
    required: z.array(z.string()).optional(),
  }).passthrough(),
}).passthrough();

const externalServerSchema: z.ZodType<ExternalServerWithTools> = z.object({
  server: z.object({
    id: z.string(),
    name: z.string(),
    url: z.string(),
    transport: z.enum(["http", "sse"]),
    headers: z.record(z.string(), z.string()).optional(),
    enabled: z.boolean(),
    requireConfirmation: z.boolean(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }).passthrough(),
  tools: z.array(toolDefinitionSchema),
}).passthrough();

const personaSchema = z.object({
  name: z.string().optional(),
  tone: z.string().optional().transform((tone): PersonaTone | undefined => {
    if (tone === "warm" || tone === "energetic" || tone === "professional" || tone === "strict") {
      return tone;
    }
    return undefined;
  }),
  catchphrase: z.string().optional(),
  strictness: z.union([z.number(), z.string()]).optional().transform((value) => {
    if (value === undefined) return undefined;
    const rawStrictness = Number(value);
    const rounded = Math.round(Number.isFinite(rawStrictness) ? rawStrictness : 3);
    return Math.min(5, Math.max(1, rounded)) as AiPersona["strictness"];
  }),
  description: z.string().optional(),
}).passthrough();

const requestSchema = z.object({
  apiKey: z.string().optional(),
  message: z.string().optional(),
  history: z.array(z.object({
    role: z.string().transform((role) => role === "assistant" ? "assistant" : "user"),
    text: z.string(),
  }).passthrough()).optional(),
  persona: personaSchema.optional(),
  planMode: z.unknown().optional().transform((mode): PlanMode | undefined =>
    mode === "parent" ? "parent" : mode === undefined ? undefined : "chill",
  ),
  context: executionContextSchema.optional(),
  externalServers: z.array(externalServerSchema).optional(),
  confirmedDecisions: z.record(z.string(), z.boolean()).optional(),
}).passthrough();

export async function POST(request: Request) {
  if (!(await requireUser())) {
    return apiError("UNAUTHENTICATED", "請先登入。", 401);
  }

  const parsed = await parseJsonBody(request, requestSchema);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;
  const message = body.message?.trim();
  if (!message) {
    return apiError("VALIDATION_ERROR", "請輸入對話內容。", 400);
  }

  const ctx: McpExecutionContext = {
    now: body.context?.nowIso ? new Date(body.context.nowIso) : new Date(),
    viewDateKeys: body.context?.viewDateKeys,
    categoryNames: body.context?.categoryNames,
    busyByDate: body.context?.busyByDate as BusyByDate | undefined,
    events: body.context?.events as McpScheduleEvent[] | undefined,
    studySessions: body.context?.studySessions as StudySession[] | undefined,
    completedStudyIds: body.context?.completedStudyIds,
  };

  try {
    const result = await runGeminiButlerLoop({
      apiKey: body.apiKey,
      message,
      history: body.history,
      persona: normalizePersona(body.persona ?? DEFAULT_AI_PERSONA),
      planMode: body.planMode ?? "chill",
      context: ctx,
      externalServers: body.externalServers ?? [],
      confirmedDecisions: body.confirmedDecisions,
    });

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI 管家呼叫失敗";
    return NextResponse.json({ mode: "error", error: message }, { status: 500 });
  }
}
