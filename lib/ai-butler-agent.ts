import { isDeleteRequest } from "./ai-butler";
import {
  isAvailabilityFollowUp,
  isAvailabilityQuestion,
  isRescheduleRequest,
  parseAvailabilityDuration,
} from "./ai-scheduling";
import { formatReplyWithPersona, DEFAULT_AI_PERSONA, type AiPersona } from "./ai-persona";
import { getDateKey, parseDateKey } from "./calendar";
import type { McpClient } from "./mcp/client";
import type {
  McpExecutionRecord,
  McpScheduleEvent,
  McpToolDefinition,
} from "./mcp/types";
import type { PlanMode, StudySession } from "./study-plan";

export type ParsedStudyRequest = {
  subject: string;
  examDateKey: string;
  topics: string[];
  chapterCount?: number;
  mode?: PlanMode;
  sessionHours?: number;
};

export type ButlerProposalItem = {
  title: string;
  category: string;
  date: string;
  start: number;
  end: number;
  repeatSeriesId?: string;
  locked?: boolean;
  fixed?: boolean;
};

export type ButlerAgentResponse = {
  reply: string;
  discoveredTools: McpToolDefinition[];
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
  usedDefaultDuration?: boolean;
};

const ZH_DIGITS: Record<string, number> = {
  一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5,
  六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
};

function parseSimpleCount(raw: string): number {
  if (/^\d+$/.test(raw)) return Number(raw);
  if (raw in ZH_DIGITS) return ZH_DIGITS[raw];
  if (raw.includes("十")) {
    const [tens, ones] = raw.split("十");
    return (tens ? (ZH_DIGITS[tens] ?? 1) : 1) * 10 + (ones ? (ZH_DIGITS[ones] ?? 0) : 0);
  }
  return 0;
}

function resolveExamDateKey(month: number, day: number, now: Date, year?: number): string | null {
  const today = parseDateKey(getDateKey(now));
  const resolvedYear = year ?? today.getFullYear();
  let candidate = new Date(resolvedYear, month - 1, day, 12);
  if (candidate.getFullYear() !== resolvedYear
    || candidate.getMonth() !== month - 1
    || candidate.getDate() !== day) {
    return null;
  }
  if (year === undefined && today.getTime() - candidate.getTime() > 180 * 86_400_000) {
    candidate = new Date(today.getFullYear() + 1, month - 1, day, 12);
  }
  return getDateKey(candidate);
}

const WEEKDAY_CHARS = "一二三四五六日天";

function getMondayOfWeek(now: Date, weekOffset = 0): Date {
  const base = parseDateKey(getDateKey(now));
  const day = base.getDay();
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  base.setDate(base.getDate() + offsetToMonday + weekOffset * 7);
  return base;
}

export function resolveTargetDateKeys(
  text: string,
  now: Date,
  viewDateKeys?: string[],
): { dateKeys?: string[]; label: string } {
  const todayKey = getDateKey(now);
  const today = parseDateKey(todayKey);

  if (/大後天/.test(text)) {
    const d = new Date(today);
    d.setDate(d.getDate() + 3);
    return { dateKeys: [getDateKey(d)], label: "大後天" };
  }
  if (/後天/.test(text)) {
    const d = new Date(today);
    d.setDate(d.getDate() + 2);
    return { dateKeys: [getDateKey(d)], label: "後天" };
  }
  if (/明天|明早|明晚/.test(text)) {
    const d = new Date(today);
    d.setDate(d.getDate() + 1);
    return { dateKeys: [getDateKey(d)], label: "明天" };
  }
  if (/今天|今日|今晚/.test(text)) {
    return { dateKeys: [todayKey], label: "今天" };
  }

  const weekdayMatch = text.match(new RegExp(`(下下|下個|下|這個|這|本)?(?:週|周|星期|禮拜)([${WEEKDAY_CHARS}])(?!末)`));
  if (weekdayMatch) {
    const prefix = weekdayMatch[1] ?? "";
    const weekdayIdx = Math.min(WEEKDAY_CHARS.indexOf(weekdayMatch[2]), 6);
    const weekOffset = prefix === "下下" ? 2 : prefix.startsWith("下") ? 1 : 0;
    const monday = getMondayOfWeek(now, weekOffset);
    const target = new Date(monday);
    target.setDate(monday.getDate() + weekdayIdx);
    if (!prefix && getDateKey(target) < todayKey) {
      target.setDate(target.getDate() + 7);
    }
    return { dateKeys: [getDateKey(target)], label: weekdayMatch[0] };
  }

  const weekendMatch = text.match(/(下下|下個|下|這個|這|本)?(週末|周末)/);
  if (weekendMatch) {
    const weekOffset = weekendMatch[1] === "下下" ? 2 : weekendMatch[1]?.startsWith("下") ? 1 : 0;
    const monday = getMondayOfWeek(now, weekOffset);
    return {
      dateKeys: [5, 6].map((idx) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + idx);
        return getDateKey(d);
      }),
      label: weekendMatch[0],
    };
  }

  if (/下下(?:週|周|星期|禮拜)/.test(text)) {
    const monday = getMondayOfWeek(now, 2);
    return {
      dateKeys: Array.from({ length: 7 }, (_, i) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        return getDateKey(d);
      }),
      label: "下下週",
    };
  }

  if (/下(?:個)?(?:週|周|星期|禮拜)/.test(text)) {
    const monday = getMondayOfWeek(now, 1);
    return {
      dateKeys: Array.from({ length: 7 }, (_, i) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        return getDateKey(d);
      }),
      label: "下週",
    };
  }

  if (/下(?:個)?月/.test(text)) {
    const start = new Date(today.getFullYear(), today.getMonth() + 1, 1, 12);
    const end = new Date(today.getFullYear(), today.getMonth() + 2, 0, 12);
    const keys: string[] = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      keys.push(getDateKey(d));
    }
    return { dateKeys: keys, label: "下個月" };
  }

  if (/本月|這(?:個)?月/.test(text)) {
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0, 12);
    const keys: string[] = [];
    for (let d = new Date(today); d <= end; d.setDate(d.getDate() + 1)) {
      keys.push(getDateKey(d));
    }
    return { dateKeys: keys, label: "本月" };
  }

  if (/明年/.test(text)) {
    const start = new Date(today.getFullYear() + 1, 0, 1, 12);
    const end = new Date(today.getFullYear() + 1, 11, 31, 12);
    const keys: string[] = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      keys.push(getDateKey(d));
    }
    return { dateKeys: keys, label: "明年" };
  }

  if (/今年/.test(text)) {
    const end = new Date(today.getFullYear(), 11, 31, 12);
    const keys: string[] = [];
    for (let d = new Date(today); d <= end; d.setDate(d.getDate() + 1)) {
      keys.push(getDateKey(d));
    }
    return { dateKeys: keys, label: "今年" };
  }

  if (/本(?:週|周)|這(?:個)?(?:週|周)/.test(text)) {
    const monday = getMondayOfWeek(now, 0);
    const keys = viewDateKeys && viewDateKeys.length > 0
      ? viewDateKeys
      : Array.from({ length: 7 }, (_, i) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        return getDateKey(d);
      });
    return { dateKeys: keys, label: "本週" };
  }

  return { dateKeys: viewDateKeys, label: "本週" };
}

export function isStudyPlanRequest(text: string): boolean {
  return /讀書計畫|讀書計劃|複習計畫|複習計劃|考前|要考|考試/.test(text)
    && (/\d{4}\s*(?:[-/年])\s*\d{1,2}\s*(?:[-/月])\s*\d{1,2}|\d{1,2}\s*(?:月|\/)\s*\d{1,2}/.test(text)
      || /章|主題|範圍/.test(text));
}

export function parseStudyPlanInstruction(
  text: string,
  defaultMode: PlanMode = "chill",
  now = new Date(),
): { ok: true; data: ParsedStudyRequest } | { ok: false; reply: string } {
  const normalized = text.normalize("NFKC");

  const fullDateMatch = normalized.match(/(\d{4})\s*(?:[-/年])\s*(\d{1,2})\s*(?:[-/月])\s*(\d{1,2})\s*日?/);
  const shortDateMatch = fullDateMatch
    ? null
    : normalized.match(/(\d{1,2})\s*(?:月|\/)\s*(\d{1,2})\s*[日號]?/);
  const dateMatch = fullDateMatch ?? shortDateMatch;
  if (!dateMatch) {
    return { ok: false, reply: "請告訴我考試日期（例如「12/18」），我才能幫你倒數排程。" };
  }
  const year = fullDateMatch ? Number(fullDateMatch[1]) : undefined;
  const month = Number(fullDateMatch ? fullDateMatch[2] : shortDateMatch?.[1]);
  const day = Number(fullDateMatch ? fullDateMatch[3] : shortDateMatch?.[2]);
  const examDateKey = resolveExamDateKey(month, day, now, year);
  if (!examDateKey) {
    return { ok: false, reply: `沒有 ${month}/${day} 這個日期，請確認考試日期。` };
  }

  let mode: PlanMode = defaultMode;
  if (/爸媽模式|嚴格模式|盡早|趕快念/.test(normalized)) mode = "parent";
  if (/爽爽模式|輕鬆模式|平均分散/.test(normalized)) mode = "chill";

  let sessionHours: number | undefined;
  const sessionMatch = normalized.match(/每次\s*(\d+(?:\.\d+)?|[一二兩三四五六七八九十]+)\s*(?:小時|hr|h)/i);
  if (sessionMatch) {
    sessionHours = /^\d/.test(sessionMatch[1])
      ? Number(sessionMatch[1])
      : parseSimpleCount(sessionMatch[1]);
  }

  const chapterMatch = normalized.match(/(?:總共|共|有)?\s*(\d+|[一二兩三四五六七八九十]+)\s*章/);
  const chapterCount = chapterMatch ? parseSimpleCount(chapterMatch[1]) : 0;

  // 嘗試擷取明確列出的主題（例如「範圍有極限、微分、積分」）
  const topicListMatch = normalized.match(/(?:章節|主題|範圍)(?:有|是|包含|為)?[:：]?\s*([^。;]+?)(?=[，,](?:\s*(?:用|以|採|幫我|請|安排|排|每次))|[。;]|$)/);
  const topics = topicListMatch
    ? topicListMatch[1]
      .split(/[、,，]/)
      .map((s) => s.trim())
      .filter((s) => Boolean(s) && !/^(?:用|以|採).*(?:模式|排)/.test(s) && !/^(?:幫我|安排|排讀書|排複習)/.test(s))
    : [];

  // 擷取科目名稱：優先找「考<科目>」
  let subject = "";
  const subjectText = normalized
    .replace(/\d{4}\s*(?:[-/年])\s*\d{1,2}\s*(?:[-/月])\s*\d{1,2}\s*日?/g, " ")
    .replace(/\d{1,2}\s*(?:月|\/)\s*\d{1,2}\s*[日號]?/g, " ");
  const examSubjectMatch = subjectText.match(/(?:要考|將考|會考|考)(?!試)\s*([^，,。.；;\d]+?)(?=[，,。.；;\s]|總共|共|有|$)/);
  const subjectBeforeExamMatch = subjectText.match(/([^，,。.；;\d]+?)\s*考試/);
  const planSubjectMatch = subjectText.match(/安排\s*([^，,。.；;]+?)(?:的)?(?:讀書計畫|讀書計劃|複習計畫|複習計劃)/);
  const cleanSubject = (candidate: string | undefined) => candidate
    ?.replace(/\d{4}\s*(?:[-/年])\s*\d{1,2}\s*(?:[-/月])\s*\d{1,2}\s*日?/g, " ")
    .replace(/\d{1,2}\s*(?:月|\/)\s*\d{1,2}\s*[日號]?/g, " ")
    .replace(/^(?:(?:我|在|於|要|將|考試|科目|考|是)\s*)+/, "")
    .replace(/\s+/g, " ")
    .replace(/^(?:的|科目)/, "")
    .replace(/(?:(?:在|於|要|的|考試|考)\s*)+$/, "")
    .replace(/(?:的)?(?:讀書計畫|讀書計劃|複習計畫|複習計劃|考試)$/, "")
    .trim() ?? "";
  subject = [
    examSubjectMatch?.[1],
    planSubjectMatch?.[1],
    subjectBeforeExamMatch?.[1],
  ].map(cleanSubject).find(Boolean) ?? "";
  if (!subject) {
    return { ok: false, reply: "請告訴我考試科目名稱（例如「12/18 要考作業系統，共 8 章」）。" };
  }

  if (topics.length === 0 && chapterCount <= 0) {
    return { ok: false, reply: `請問「${subject}」總共有幾章，或有哪些複習主題呢？` };
  }

  return {
    ok: true,
    data: {
      subject,
      examDateKey,
      topics,
      chapterCount: chapterCount > 0 ? chapterCount : undefined,
      mode,
      sessionHours,
    },
  };
}

export async function runButlerWithMcp(options: {
  text: string;
  mcpClient: McpClient;
  persona?: AiPersona;
  planMode?: PlanMode;
  now?: Date;
  viewDateKeys?: string[];
  isGroupMode?: boolean;
  activeGroupId?: string | null;
  activeGroupName?: string | null;
  lastAvailabilityQuery?: {
    dateKeys: string[];
    durationHours: number;
    groupId: string | null;
    groupName: string | null;
    isGroupQuery: boolean;
    periodLabel: string;
  } | null;
}): Promise<ButlerAgentResponse> {
  const persona = options.persona ?? DEFAULT_AI_PERSONA;
  const now = options.now ?? new Date();
  const text = options.text.trim();
  const toolRecords: McpExecutionRecord[] = [];

  // 1. MCP 動態探索：透過 tools/list 取得可用工具
  const discoveredTools = await options.mcpClient.listTools();
  const hasTool = (name: string) => discoveredTools.some((tool) => tool.name === name);

  // 2. 判斷意圖並選擇對應的 MCP 工具
  if (isDeleteRequest(text) && hasTool("find_events_to_delete")) {
    const { result, record } = await options.mcpClient.callTool("find_events_to_delete", {
      query: text,
    });
    toolRecords.push(record);
    const candidates = (result.structuredContent?.candidates as McpScheduleEvent[] | undefined) ?? [];
    const baseReply = candidates.length > 0
      ? "找到下面的行程。小組行程可選「只對我隱藏」或「刪除（所有人）」。"
      : "找不到符合的行程。可以說行程名稱或日期，例如「刪除釣魚」或「取消下週三的讀書」。";
    return {
      reply: formatReplyWithPersona(baseReply, persona, { isError: candidates.length === 0 }),
      discoveredTools,
      toolRecords,
      deleteCandidates: candidates,
    };
  }

  if (/今天.*(?:幾月幾號|幾月幾日|日期|星期幾)|現在.*日期/.test(text) && hasTool("get_current_date")) {
    const { result, record } = await options.mcpClient.callTool("get_current_date", {});
    toolRecords.push(record);
    const baseReply = result.content[0]?.text ?? "";
    return {
      reply: formatReplyWithPersona(baseReply, persona),
      discoveredTools,
      toolRecords,
    };
  }

  if (/讀書進度|複習進度|念完多少|進度如何/.test(text) && hasTool("analyze_study_progress")) {
    const { result, record } = await options.mcpClient.callTool("analyze_study_progress", {});
    toolRecords.push(record);
    return {
      reply: formatReplyWithPersona(result.content[0]?.text ?? "", persona, { isError: Boolean(result.isError) }),
      discoveredTools,
      toolRecords,
    };
  }

  if (/有什麼行程|有什麼安排|行程表|課表|查.*行程|看.*行程|行事曆有|(?:今天|明天|後天|大後天|(?:這|本|下|下下)?(?:週|周|星期|禮拜)[一二三四五六日天]?|週末|周末)要幹嘛/.test(text) && hasTool("list_events")) {
    const resolved = resolveTargetDateKeys(text, now, options.viewDateKeys);

    const { result, record } = await options.mcpClient.callTool("list_events", {
      ...(resolved.dateKeys ? { dateKeys: resolved.dateKeys } : {}),
    });
    toolRecords.push(record);
    return {
      reply: formatReplyWithPersona(result.content[0]?.text ?? "", persona),
      discoveredTools,
      toolRecords,
    };
  }

  const isFollowUp = Boolean(options.lastAvailabilityQuery)
    && isAvailabilityFollowUp(text)
    && !isRescheduleRequest(text);
  if ((isAvailabilityQuestion(text) || isFollowUp) && hasTool("find_available_slots")) {
    const needsGroup = isFollowUp
      ? options.lastAvailabilityQuery!.isGroupQuery
      : Boolean(options.isGroupMode) || /小組|大家|成員|共同/.test(text);

    if (needsGroup && !options.activeGroupId && !options.lastAvailabilityQuery?.groupId) {
      return {
        reply: formatReplyWithPersona("請先選擇或建立小組，我才能查詢大家的共同空檔。", persona, { isError: true }),
        discoveredTools,
        toolRecords,
      };
    }

    const durationHours = isFollowUp
      ? options.lastAvailabilityQuery!.durationHours
      : parseAvailabilityDuration(text);
    if (durationHours === null) {
      return {
        reply: formatReplyWithPersona("查詢時長必須大於 0 小時且不可超過一天，請調整後再試。", persona, { isError: true }),
        discoveredTools,
        toolRecords,
      };
    }

    const resolved = isFollowUp
      ? { dateKeys: options.lastAvailabilityQuery!.dateKeys, label: options.lastAvailabilityQuery!.periodLabel }
      : resolveTargetDateKeys(text, now, options.viewDateKeys);
    const dateKeys = resolved.dateKeys ?? [];
    const periodLabel = resolved.label;

    const { result, record } = await options.mcpClient.callTool("find_available_slots", {
      dateKeys,
      durationHours,
    });
    toolRecords.push(record);
    const rawSlots = (result.structuredContent?.slots as Array<{ date: string; start: number; end: number }> | undefined) ?? [];
    const periodMatch = text.match(/凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|晚間/)?.[0];
    const periodBounds = periodMatch === "凌晨" ? { start: 0, end: 6 }
      : (periodMatch === "清晨" || periodMatch === "早上" || periodMatch === "上午") ? { start: 6, end: 12 }
      : periodMatch === "中午" ? { start: 11, end: 14 }
      : periodMatch === "下午" ? { start: 12, end: 18 }
      : periodMatch === "傍晚" ? { start: 17, end: 20 }
      : (periodMatch === "晚上" || periodMatch === "晚間") ? { start: 18, end: 24 }
      : null;
    const slots = periodBounds
      ? rawSlots
        .map((s) => ({
          date: s.date,
          start: Math.max(s.start, periodBounds.start),
          end: Math.min(s.end, periodBounds.end),
        }))
        .filter((s) => s.end - s.start >= durationHours)
      : rawSlots;

    return {
      reply: formatReplyWithPersona(result.content[0]?.text ?? "", persona, { isError: slots.length === 0 }),
      discoveredTools,
      toolRecords,
      availabilityResult: {
        dateKeys,
        durationHours,
        isGroupQuery: needsGroup,
        periodLabel,
        slots,
      },
    };
  }

  // 3. 考試倒數讀書計畫 -> 呼叫 MCP create_study_plan
  if (isStudyPlanRequest(text) && hasTool("create_study_plan")) {
    const parsed = parseStudyPlanInstruction(text, options.planMode ?? "chill", now);
    if (!parsed.ok) {
      return {
        reply: formatReplyWithPersona(parsed.reply, persona, { isError: true }),
        discoveredTools,
        toolRecords,
      };
    }

    const { result, record } = await options.mcpClient.callTool("create_study_plan", {
      subject: parsed.data.subject,
      examDateKey: parsed.data.examDateKey,
      topics: parsed.data.topics,
      chapterCount: parsed.data.chapterCount,
      mode: parsed.data.mode ?? options.planMode ?? "chill",
      sessionHours: parsed.data.sessionHours,
    });
    toolRecords.push(record);

    if (result.isError) {
      return {
        reply: formatReplyWithPersona(result.content[0]?.text ?? "無法產生讀書計畫。", persona, { isError: true }),
        discoveredTools,
        toolRecords,
      };
    }

    const sessions = (result.structuredContent?.sessions as StudySession[] | undefined) ?? [];
    const mode = (result.structuredContent?.mode as PlanMode | undefined) ?? parsed.data.mode ?? "chill";
    const totalHours = Number(result.structuredContent?.totalHours ?? 0);
    const proposals: ButlerProposalItem[] = sessions.map((session) => ({
      title: session.title,
      category: session.category,
      date: session.dateKey,
      start: session.start,
      end: session.end,
      locked: true,
    }));

    const defaultDurationHint = parsed.data.sessionHours === undefined
      ? " 未指定每次時長，先以每次 1 小時為基準安排。"
      : "";
    const baseReply = `${result.content[0]?.text ?? ""}${defaultDurationHint} 請確認以下排程提案，確認後才會寫入行事曆並鎖定讀書時段。`;
    return {
      reply: formatReplyWithPersona(baseReply, persona),
      discoveredTools,
      toolRecords,
      proposals,
      studyPlanMeta: {
        subject: parsed.data.subject,
        examDateKey: parsed.data.examDateKey,
        mode,
        totalHours,
        sessions,
      },
    };
  }

  // 4. 一般自然語言排程 -> 先判斷是否有排程意圖，避免純閒聊或無效輸入產生誤報的 MCP 錯誤
  const hasScheduleSignal = /安排|排程|排入|排|預留|新增|加入|找|明天|後天|大後天|今天|今日|今晚|明早|明晚|週|周|星期|禮拜|每天|每日|天天|凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|晚間|小時|分鐘|鐘頭|\d{1,2}\s*(?:[:：]\d{2}|點|月|\/)/.test(text);
  if (!hasScheduleSignal) {
    return {
      reply: formatReplyWithPersona(
        "我可以幫你排行程、安排考試倒數讀書計畫或查空檔。例如「下週三下午排 2 小時複習微積分」或「我 12/18 要考作業系統，共 8 章，幫我安排讀書計畫」。",
        persona,
      ),
      discoveredTools,
      toolRecords,
    };
  }

  if (hasTool("schedule_tasks")) {
    const { result, record } = await options.mcpClient.callTool("schedule_tasks", {
      text,
      mode: options.planMode ?? "chill",
    });
    toolRecords.push(record);

    if (result.isError) {
      return {
        reply: formatReplyWithPersona(result.content[0]?.text ?? "無法安排排程。", persona, { isError: true }),
        discoveredTools,
        toolRecords,
      };
    }

    const proposals = (result.structuredContent?.proposals as ButlerProposalItem[] | undefined) ?? [];
    const usedDefaultDuration = Boolean(result.structuredContent?.usedDefaultDuration);
    const baseReply = `我整理了排程提案${usedDefaultDuration ? "（沒說時長的先排 1 小時）" : ""}，確認前不會新增到行事曆。`;

    return {
      reply: formatReplyWithPersona(baseReply, persona),
      discoveredTools,
      toolRecords,
      proposals,
      usedDefaultDuration,
    };
  }

  return {
    reply: formatReplyWithPersona("目前沒有可用的排程工具，請稍後再試。", persona, { isError: true }),
    discoveredTools,
    toolRecords,
  };
}
