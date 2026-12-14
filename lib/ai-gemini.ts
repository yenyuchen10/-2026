import type { AiPersona } from "./ai-persona";
import { TONE_LABELS } from "./ai-persona";
import { buildExternalExecutionRecord, executeExternalMcpAction } from "./mcp/external";
import { createRiriMcpServer } from "./mcp/tools";
import type {
  ExternalMcpServerConfig,
  JsonSchemaProperty,
  McpExecutionContext,
  McpExecutionRecord,
  McpScheduleEvent,
  McpToolDefinition,
} from "./mcp/types";
import type { ButlerProposalItem } from "./ai-butler-agent";
import type { PlanMode, StudySession } from "./study-plan";

export type ExternalServerWithTools = {
  server: ExternalMcpServerConfig;
  tools: McpToolDefinition[];
};

export type PendingToolConfirmation = {
  id: string;
  qualifiedName: string;
  serverId: string;
  serverName: string;
  toolName: string;
  arguments: Record<string, unknown>;
};

export type ToolConfirmationDecision = {
  id: string;
  approved: boolean;
};

export type GeminiButlerResult =
  | { mode: "fallback"; reason: string }
  | {
      mode: "confirm";
      pendingConfirmations: PendingToolConfirmation[];
      toolRecords: McpExecutionRecord[];
      reply: string;
    }
  | {
      mode: "gemini";
      reply: string;
      toolRecords: McpExecutionRecord[];
      proposals?: ButlerProposalItem[];
      studyPlanMeta?: {
        subject: string;
        examDateKey: string;
        mode: PlanMode;
        totalHours: number;
        sessions: StudySession[];
      };
      deleteCandidates?: McpScheduleEvent[];
      availabilityResult?: {
        dateKeys: string[];
        durationHours: number;
        isGroupQuery: boolean;
        periodLabel: string;
        slots: Array<{ date: string; start: number; end: number }>;
      };
    };

type QualifiedToolEntry = {
  qualifiedName: string;
  source: "builtin" | "external";
  tool: McpToolDefinition;
  server?: ExternalMcpServerConfig;
};

const GEMINI_MODEL = "gemini-2.5-flash";
const MAX_TOOL_ROUNDS = 5;

function sanitizeSchemaProperty(prop: JsonSchemaProperty): Record<string, unknown> {
  const out: Record<string, unknown> = {
    type: prop.type,
  };
  if (prop.description) out.description = prop.description;
  if (prop.enum && prop.enum.length > 0) out.enum = prop.enum;
  if (prop.items) out.items = sanitizeSchemaProperty(prop.items);
  return out;
}

export function sanitizeGeminiParameters(tool: McpToolDefinition): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  for (const [key, prop] of Object.entries(tool.inputSchema?.properties ?? {})) {
    properties[key] = sanitizeSchemaProperty(prop);
  }
  const result: Record<string, unknown> = {
    type: "object",
    properties,
  };
  if (tool.inputSchema?.required && tool.inputSchema.required.length > 0) {
    result.required = tool.inputSchema.required;
  }
  return result;
}

export function buildQualifiedToolMap(
  builtinTools: McpToolDefinition[],
  externalServers: ExternalServerWithTools[],
): Map<string, QualifiedToolEntry> {
  const map = new Map<string, QualifiedToolEntry>();

  for (const tool of builtinTools) {
    map.set(tool.name, {
      qualifiedName: tool.name,
      source: "builtin",
      tool,
    });
  }

  externalServers.forEach(({ server, tools }, serverIdx) => {
    if (!server.enabled) return;
    for (const tool of tools) {
      const safeToolName = tool.name.replace(/[^a-zA-Z0-9_-]/g, "_");
      let qualifiedName = `ext_${serverIdx}_${safeToolName}`.slice(0, 64);
      let suffix = 1;
      while (map.has(qualifiedName)) {
        qualifiedName = `ext_${serverIdx}_${suffix++}_${safeToolName}`.slice(0, 64);
      }
      map.set(qualifiedName, {
        qualifiedName,
        source: "external",
        tool,
        server,
      });
    }
  });

  return map;
}

function buildSystemInstruction(persona: AiPersona, planMode: PlanMode, nowIso: string): string {
  const planStrategy = planMode === "parent"
    ? "優先安排讀書，有未完成鎖定讀書時段時不得排入娛樂"
    : "平均分散安排讀書時段";
  return [
    `你是「${persona.name}」，的 AI 管家。`,
    `語氣風格：${TONE_LABELS[persona.tone]}；嚴格程度：${persona.strictness}/5。`,
    persona.catchphrase ? `適時自然融入你的口頭禪：「${persona.catchphrase}」。` : "",
    `目前讀書計畫安排方式：${planStrategy}。`,
    `目前參考時間（ISO）：${nowIso}。`,
    "你必須一律使用「繁體中文（台灣習慣用語）」回覆（例如：使用者、設定、建立、確認、行程、空檔、類別）。",
    "遇到排程、讀書計畫、空檔查詢、刪除行程或需要外部工具資訊時，優先呼叫對應的 MCP 工具，再根據工具結果精簡且清楚地回覆使用者。",
    "寫入個人行事曆時，只能透過排程工具產生提案，提醒使用者點擊「確認」後才會正式寫入。",
  ]
    .filter(Boolean)
    .join("\n");
}

type GeminiPart =
  | { text: string }
  | { functionCall: { name: string; args?: Record<string, unknown> } }
  | { functionResponse: { name: string; response: Record<string, unknown> } };

type GeminiContent = {
  role: "user" | "model";
  parts: GeminiPart[];
};

export async function runGeminiButlerLoop(params: {
  apiKey?: string;
  message: string;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  persona: AiPersona;
  planMode: PlanMode;
  context: McpExecutionContext;
  externalServers: ExternalServerWithTools[];
  confirmedDecisions?: Record<string, boolean>;
}): Promise<GeminiButlerResult> {
  const resolvedKey = params.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!resolvedKey) {
    return { mode: "fallback", reason: "未設定 GEMINI_API_KEY" };
  }

  const mcpServer = createRiriMcpServer();
  const builtinTools = mcpServer.listTools().tools;
  const toolMap = buildQualifiedToolMap(builtinTools, params.externalServers);

  const functionDeclarations = Array.from(toolMap.values()).map((entry) => ({
    name: entry.qualifiedName,
    description:
      entry.source === "external" && entry.server
        ? `[外部 MCP: ${entry.server.name}] ${entry.tool.description || entry.tool.name}`
        : entry.tool.description,
    parameters: sanitizeGeminiParameters(entry.tool),
  }));

  const contents: GeminiContent[] = (params.history ?? []).slice(-8).map((item) => ({
    role: item.role === "assistant" ? "model" : "user",
    parts: [{ text: item.text }],
  }));
  contents.push({ role: "user", parts: [{ text: params.message }] });

  const nowIso = (params.context.now ?? new Date()).toISOString();
  const systemInstruction = {
    parts: [{ text: buildSystemInstruction(params.persona, params.planMode, nowIso) }],
  };

  const toolRecords: McpExecutionRecord[] = [];
  let proposals: ButlerProposalItem[] | undefined;
  let studyPlanMeta: Extract<GeminiButlerResult, { mode: "gemini" }>["studyPlanMeta"];
  let deleteCandidates: McpScheduleEvent[] | undefined;
  let availabilityResult: Extract<GeminiButlerResult, { mode: "gemini" }>["availabilityResult"];

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(resolvedKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction,
          contents,
          tools: functionDeclarations.length > 0 ? [{ functionDeclarations }] : undefined,
        }),
      },
    );

    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      throw new Error(`Gemini API 錯誤（HTTP ${response.status}）${errBody ? `: ${errBody.slice(0, 200)}` : ""}`);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
    };
    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    const functionCalls = parts.filter(
      (part): part is { functionCall: { name: string; args?: Record<string, unknown> } } =>
        "functionCall" in part && Boolean(part.functionCall?.name),
    );

    if (functionCalls.length === 0) {
      const replyText = parts
        .filter((part): part is { text: string } => "text" in part && typeof part.text === "string")
        .map((part) => part.text)
        .join("\n")
        .trim();

      return {
        mode: "gemini",
        reply: replyText || "已完成處理。",
        toolRecords,
        proposals,
        studyPlanMeta,
        deleteCandidates,
        availabilityResult,
      };
    }

    contents.push({ role: "model", parts });

    const pendingConfirmations: PendingToolConfirmation[] = [];
    for (let idx = 0; idx < functionCalls.length; idx++) {
      const call = functionCalls[idx].functionCall;
      const entry = toolMap.get(call.name);
      const confirmId = `${round}-${idx}-${call.name}`;
      if (
        entry?.source === "external" &&
        entry.server?.requireConfirmation &&
        params.confirmedDecisions?.[confirmId] === undefined
      ) {
        pendingConfirmations.push({
          id: confirmId,
          qualifiedName: call.name,
          serverId: entry.server.id,
          serverName: entry.server.name,
          toolName: entry.tool.name,
          arguments: call.args ?? {},
        });
      }
    }

    if (pendingConfirmations.length > 0) {
      return {
        mode: "confirm",
        pendingConfirmations,
        toolRecords,
        reply: "以下外部 MCP 工具設定為「執行前需確認」，請選擇是否允許執行：",
      };
    }

    const responseParts: GeminiPart[] = [];
    for (let idx = 0; idx < functionCalls.length; idx++) {
      const call = functionCalls[idx].functionCall;
      const entry = toolMap.get(call.name);
      const args = call.args ?? {};
      const confirmId = `${round}-${idx}-${call.name}`;

      if (!entry) {
        responseParts.push({
          functionResponse: {
            name: call.name,
            response: { isError: true, text: `找不到工具 ${call.name}` },
          },
        });
        continue;
      }

      if (entry.source === "builtin") {
        const startedAt = Date.now();
        const toolResult = await mcpServer.callTool(entry.tool.name, args, params.context);
        const durationMs = Math.max(0, Date.now() - startedAt);
        toolRecords.push({
          id: `mcp-${startedAt}-${Math.random().toString(36).slice(2, 7)}`,
          toolName: entry.tool.name,
          arguments: args,
          result: toolResult,
          isError: Boolean(toolResult.isError),
          durationMs,
          timestamp: new Date(startedAt).toISOString(),
          serverName: "riri-schedule-mcp",
          source: "builtin",
        });

        const sc = toolResult.structuredContent;
        if (sc) {
          if (entry.tool.name === "create_study_plan" && Array.isArray(sc.sessions)) {
            const sessions = sc.sessions as StudySession[];
            proposals = sessions.map((s) => ({
              title: s.title,
              category: s.category,
              date: s.dateKey,
              start: s.start,
              end: s.end,
              locked: true,
            }));
            studyPlanMeta = {
              subject: String(sc.subject ?? ""),
              examDateKey: String(sc.examDateKey ?? ""),
              mode: (sc.mode as PlanMode) ?? params.planMode,
              totalHours: Number(sc.totalHours ?? 0),
              sessions,
            };
          } else if (entry.tool.name === "schedule_tasks" && Array.isArray(sc.proposals)) {
            proposals = sc.proposals as ButlerProposalItem[];
          } else if (entry.tool.name === "find_events_to_delete" && Array.isArray(sc.candidates)) {
            deleteCandidates = sc.candidates as McpScheduleEvent[];
          } else if (entry.tool.name === "find_available_slots" && Array.isArray(sc.slots)) {
            availabilityResult = {
              dateKeys: (sc.dateKeys as string[]) ?? [],
              durationHours: Number(sc.durationHours ?? 1),
              isGroupQuery: Boolean(sc.isGroupQuery),
              periodLabel: String(sc.periodLabel ?? ""),
              slots: sc.slots as Array<{ date: string; start: number; end: number }>,
            };
          }
        }

        responseParts.push({
          functionResponse: {
            name: call.name,
            response: {
              isError: Boolean(toolResult.isError),
              text: toolResult.content.map((c) => c.text).join("\n"),
              structuredContent: toolResult.structuredContent ?? null,
            },
          },
        });
      } else if (entry.server) {
        if (entry.server.requireConfirmation && params.confirmedDecisions?.[confirmId] === false) {
          const deniedResult = {
            isError: true,
            content: [{ type: "text" as const, text: "使用者已拒絕執行此外部 MCP 工具" }],
          };
          toolRecords.push(
            buildExternalExecutionRecord({
              server: entry.server,
              toolName: entry.tool.name,
              arguments: args,
              result: deniedResult,
              durationMs: 0,
            }),
          );
          responseParts.push({
            functionResponse: {
              name: call.name,
              response: { isError: true, text: "使用者已拒絕執行此工具" },
            },
          });
          continue;
        }

        try {
          const out = await executeExternalMcpAction({
            action: "callTool",
            server: entry.server,
            toolName: entry.tool.name,
            arguments: args,
          });
          const result = out.result ?? { content: [] };
          toolRecords.push(
            buildExternalExecutionRecord({
              server: entry.server,
              toolName: entry.tool.name,
              arguments: args,
              result,
              durationMs: out.durationMs,
            }),
          );
          responseParts.push({
            functionResponse: {
              name: call.name,
              response: {
                isError: Boolean(result.isError),
                text: result.content.map((c) => c.text).join("\n"),
                structuredContent: result.structuredContent ?? null,
              },
            },
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "外部工具執行失敗";
          const errResult = { isError: true, content: [{ type: "text" as const, text: msg }] };
          toolRecords.push(
            buildExternalExecutionRecord({
              server: entry.server,
              toolName: entry.tool.name,
              arguments: args,
              result: errResult,
              durationMs: 0,
            }),
          );
          responseParts.push({
            functionResponse: {
              name: call.name,
              response: { isError: true, text: msg },
            },
          });
        }
      }
    }

    contents.push({ role: "user", parts: responseParts });
  }

  return {
    mode: "gemini",
    reply: "已執行多輪 MCP 工具呼叫，請查看上方工具執行紀錄。",
    toolRecords,
    proposals,
    studyPlanMeta,
    deleteCandidates,
    availabilityResult,
  };
}
