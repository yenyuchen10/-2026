import { NextResponse } from "next/server";
import {
  runGeminiButlerLoop,
  type ExternalServerWithTools,
} from "@/lib/ai-gemini";
import { DEFAULT_AI_PERSONA, normalizePersona, type AiPersona } from "@/lib/ai-persona";
import type { McpExecutionContext, McpScheduleEvent } from "@/lib/mcp/types";
import type { BusyByDate, PlanMode, StudySession } from "@/lib/study-plan";

type ButlerApiRequest = {
  apiKey?: string;
  message?: string;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  persona?: Partial<AiPersona>;
  planMode?: PlanMode;
  context?: {
    nowIso?: string;
    viewDateKeys?: string[];
    categoryNames?: string[];
    busyByDate?: BusyByDate;
    events?: McpScheduleEvent[];
    studySessions?: StudySession[];
    completedStudyIds?: string[];
  };
  externalServers?: ExternalServerWithTools[];
  confirmedDecisions?: Record<string, boolean>;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ButlerApiRequest;
    const message = body.message?.trim();
    if (!message) {
      return NextResponse.json({ error: "請輸入對話內容" }, { status: 400 });
    }

    const ctx: McpExecutionContext = {
      now: body.context?.nowIso ? new Date(body.context.nowIso) : new Date(),
      viewDateKeys: body.context?.viewDateKeys,
      categoryNames: body.context?.categoryNames,
      busyByDate: body.context?.busyByDate,
      events: body.context?.events,
      studySessions: body.context?.studySessions,
      completedStudyIds: body.context?.completedStudyIds,
    };

    const result = await runGeminiButlerLoop({
      apiKey: body.apiKey,
      message,
      history: body.history,
      persona: normalizePersona(body.persona ?? DEFAULT_AI_PERSONA),
      planMode: body.planMode === "parent" ? "parent" : "chill",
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
