import { findEventsToDelete, planFromMessage } from "../ai-butler";
import { findAvailableScheduleSlots, getCurrentDateReply } from "../ai-scheduling";
import { getDateKey, parseDateKey } from "../calendar";
import type { TimeRange } from "../schedules";
import {
  analyzeStudyProgress,
  applyStudySessionChange,
  canScheduleEntertainment,
  createStudyPlan,
  getEntertainmentBlockedMessage,
  getStudyPlanFailureMessage,
  PLAN_STRATEGY_LABELS,
  type BusyByDate,
  type PlanMode,
  type StudySession,
} from "../study-plan";
import { McpServer } from "./server";
import type { McpExecutionContext, McpToolCallResult } from "./types";

function buildBusyByDate(context: McpExecutionContext): BusyByDate {
  if (context.busyByDate) return context.busyByDate;
  const map: BusyByDate = {};
  for (const event of context.events ?? []) {
    if (event.masked) continue;
    (map[event.date] ??= []).push({ start: event.start, end: event.end });
  }
  return map;
}

function defaultBusyFor(context: McpExecutionContext): (dateKey: string) => TimeRange[][] {
  if (context.busyFor) return context.busyFor;
  const byDate = buildBusyByDate(context);
  return (dateKey: string) => [byDate[dateKey] ?? []];
}

function okResult(text: string, structuredContent?: Record<string, unknown>): McpToolCallResult {
  return {
    content: [{ type: "text", text }],
    structuredContent,
  };
}

function errorResult(text: string, structuredContent?: Record<string, unknown>): McpToolCallResult {
  return {
    isError: true,
    content: [{ type: "text", text }],
    structuredContent,
  };
}

export function createRiriMcpServer() {
  const server = new McpServer({ name: "riri-schedule-mcp", version: "1.0.0" });

  server.registerTool(
    {
      name: "create_study_plan",
      description: "建立考試倒數讀書計畫，支援平均分散排程與優先安排讀書兩種策略，自動排除既有行事曆衝突並將讀書時段標記為鎖定。",
      inputSchema: {
        type: "object",
        properties: {
          subject: { type: "string", description: "考試科目名稱，例如：作業系統" },
          examDateKey: { type: "string", description: "考試日期（YYYY-MM-DD）" },
          topics: {
            type: "array",
            description: "複習章節或主題列表",
            items: { type: "string" },
          },
          chapterCount: { type: "integer", description: "若未提供 topics，可指定總章節數（例如 8）" },
          mode: {
            type: "string",
            enum: ["chill", "parent"],
            description: "讀書計畫策略：chill（平均分散）或 parent（優先安排讀書）",
          },
          sessionHours: { type: "number", description: "每次複習時數（預設 1 小時）" },
          maxHoursPerDay: { type: "number", description: "每日最多複習時數（預設 4 小時）" },
        },
        required: ["subject", "examDateKey"],
      },
    },
    (args, context) => {
      const subject = String(args.subject ?? "").trim();
      const examDateKey = String(args.examDateKey ?? "").trim();
      const mode: PlanMode = args.mode === "parent" ? "parent" : "chill";
      const rawTopics = Array.isArray(args.topics)
        ? args.topics.map((item) => String(item).trim()).filter(Boolean)
        : [];
      const chapterCount = typeof args.chapterCount === "number" && args.chapterCount > 0
        ? Math.floor(args.chapterCount)
        : 0;
      const topics = rawTopics.length > 0
        ? rawTopics
        : Array.from({ length: chapterCount }, (_, index) => `第 ${index + 1} 章`);

      const sessionHours = typeof args.sessionHours === "number" ? args.sessionHours : undefined;
      const maxHoursPerDay = typeof args.maxHoursPerDay === "number" ? args.maxHoursPerDay : undefined;
      const busyByDate = buildBusyByDate(context);
      const now = context.now ?? new Date();

      const result = createStudyPlan(
        {
          subject,
          mode,
          examDateKey,
          topics,
          sessionHours,
          maxHoursPerDay,
        },
        busyByDate,
        now,
      );

      if (!result.success) {
        const message = getStudyPlanFailureMessage(result.reason, result.shortfallHours);
        return errorResult(message, {
          reason: result.reason,
          shortfallHours: result.shortfallHours ?? null,
        });
      }

      return okResult(
        result.shortfallHours
          ? `已用「${PLAN_STRATEGY_LABELS[mode]}」先為「${subject}」安排 ${result.sessions.length} 筆倒數複習時段（共 ${result.totalHours} 小時），期限內還缺 ${result.shortfallHours} 小時；確認後才會寫入。`
          : `已用「${PLAN_STRATEGY_LABELS[mode]}」為「${subject}」產生 ${result.sessions.length} 筆倒數複習時段（共 ${result.totalHours} 小時，皆為鎖定狀態）。`,
        {
          subject,
          examDateKey,
          mode,
          modeLabel: PLAN_STRATEGY_LABELS[mode],
          totalHours: result.totalHours,
          shortfallHours: result.shortfallHours ?? 0,
          sessions: result.sessions,
        },
      );
    },
  );

  server.registerTool(
    {
      name: "modify_study_session",
      description: "修改已鎖定的考試複習時段；若時段已鎖定且未經使用者明確確認，會回傳需要確認的錯誤。",
      inputSchema: {
        type: "object",
        properties: {
          sessionId: { type: "string", description: "要修改的複習時段 ID" },
          dateKey: { type: "string", description: "新的日期（YYYY-MM-DD）" },
          start: { type: "number", description: "新的開始時間（小時，例如 14 或 14.5）" },
          end: { type: "number", description: "新的結束時間（小時）" },
          examDateKey: { type: "string", description: "考試日期（YYYY-MM-DD）" },
          userConfirmed: { type: "boolean", description: "使用者是否已明確確認修改鎖定時段" },
        },
        required: ["sessionId", "dateKey", "start", "end", "examDateKey"],
      },
    },
    (args, context) => {
      const sessions: StudySession[] = context.studySessions ?? [];
      const sessionId = String(args.sessionId ?? "");
      const dateKey = String(args.dateKey ?? "");
      const start = Number(args.start);
      const end = Number(args.end);
      const examDateKey = String(args.examDateKey ?? "");
      const userConfirmed = Boolean(args.userConfirmed);

      try {
        const updated = applyStudySessionChange(
          sessions,
          sessionId,
          { dateKey, start, end },
          {
            examDateKey,
            userConfirmed,
            busyByDate: buildBusyByDate(context),
          },
        );
        return okResult("已更新複習時段。", { sessions: updated });
      } catch (error) {
        const code = error instanceof Error ? error.message : "UNKNOWN";
        const friendly: Record<string, string> = {
          NOT_FOUND: "找不到指定的複習時段。",
          VALIDATION_ERROR: "新的時間區間無效。",
          EXAM_DATE_FIXED: "考試日期固定，複習時段不可移到考試當天或之後。",
          NEEDS_CONFIRMATION: "此複習時段已鎖定，必須經過使用者明確確認才能修改。",
          CONFLICT: "新的時段與其他行程衝突。",
        };
        return errorResult(friendly[code] ?? code, { code });
      }
    },
  );

  server.registerTool(
    {
      name: "check_entertainment_allowed",
      description: "檢查指定時段是否允許安排娛樂行程（優先安排讀書策略會要求先完成排在之後的讀書進度）。",
      inputSchema: {
        type: "object",
        properties: {
          mode: { type: "string", enum: ["chill", "parent"], description: "讀書計畫人設" },
          dateKey: { type: "string", description: "候選娛樂日期（YYYY-MM-DD）" },
          start: { type: "number", description: "候選開始時間" },
          end: { type: "number", description: "候選結束時間" },
        },
        required: ["mode", "dateKey", "start", "end"],
      },
    },
    (args, context) => {
      const mode: PlanMode = args.mode === "parent" ? "parent" : "chill";
      const candidate = {
        dateKey: String(args.dateKey ?? ""),
        start: Number(args.start),
        end: Number(args.end),
      };
      const check = canScheduleEntertainment(
        mode,
        context.studySessions ?? [],
        context.completedStudyIds ?? [],
        candidate,
      );
      if (!check.allowed) {
        return errorResult(getEntertainmentBlockedMessage(check.blockingTitles), {
          allowed: false,
          reason: check.reason,
          blockingTitles: check.blockingTitles,
        });
      }
      return okResult("可以安排這個娛樂時段。", { allowed: true });
    },
  );

  server.registerTool(
    {
      name: "analyze_study_progress",
      description: "分析目前鎖定複習時段的完成進度與逾期狀況。",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    (_args, context) => {
      const summary = analyzeStudyProgress(
        context.studySessions ?? [],
        context.completedStudyIds ?? [],
        context.now ?? new Date(),
      );
      return okResult(
        `已完成 ${summary.completedHours} / ${summary.totalHours} 小時，剩餘 ${summary.remainingHours} 小時${summary.onTrack ? "，進度正常" : `，有 ${summary.overdueSessions.length} 個逾期時段`}。`,
        summary,
      );
    },
  );

  server.registerTool(
    {
      name: "schedule_tasks",
      description: "解析自然語言排程指令，檢查個人或小組行事曆空檔並產生排程提案。",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string", description: "使用者的自然語言排程需求" },
          mode: { type: "string", enum: ["chill", "parent"], description: "若使用優先安排讀書策略，會檢查娛樂時段限制" },
        },
        required: ["text"],
      },
    },
    (args, context) => {
      const text = String(args.text ?? "");
      const now = context.now ?? new Date();
      const todayKey = getDateKey(now);
      const viewDateKeys = context.viewDateKeys && context.viewDateKeys.length > 0
        ? context.viewDateKeys
        : Array.from({ length: 7 }, (_, i) => {
          const d = parseDateKey(todayKey);
          d.setDate(d.getDate() + i);
          return getDateKey(d);
        });

      const result = planFromMessage(text, {
        viewDateKeys,
        busyFor: defaultBusyFor(context),
        fixedBusyFor: context.fixedBusyFor,
        categoryNames: context.categoryNames,
        defaultTitle: context.defaultTitle,
        now,
      });

      if (!result.success) {
        return errorResult(result.reply);
      }

      const mode: PlanMode = args.mode === "parent" ? "parent" : "chill";
      if (mode === "parent" && (context.studySessions?.length ?? 0) > 0) {
        const entertainment = result.proposals.find((item) => item.category === "娛樂");
        if (entertainment) {
          const check = canScheduleEntertainment(
            mode,
            context.studySessions ?? [],
            context.completedStudyIds ?? [],
            { dateKey: entertainment.date, start: entertainment.start, end: entertainment.end },
          );
          if (!check.allowed) {
            return errorResult(getEntertainmentBlockedMessage(check.blockingTitles), {
              blockedByParentMode: true,
              blockingTitles: check.blockingTitles,
            });
          }
        }
      }

      return okResult(
        `已產生 ${result.proposals.length} 筆排程提案。`,
        {
          proposals: result.proposals,
          usedDefaultDuration: result.usedDefaultDuration,
        },
      );
    },
  );

  server.registerTool(
    {
      name: "find_available_slots",
      description: "查詢個人或小組在指定日期範圍內符合連續時長需求的可用空檔。",
      inputSchema: {
        type: "object",
        properties: {
          dateKeys: { type: "array", items: { type: "string" }, description: "要查詢的日期陣列（YYYY-MM-DD）" },
          durationHours: { type: "number", description: "需要的連續時數" },
        },
        required: ["dateKeys", "durationHours"],
      },
    },
    (args, context) => {
      const dateKeys = Array.isArray(args.dateKeys) ? args.dateKeys.map(String) : [];
      const durationHours = Number(args.durationHours ?? 1);
      const busyFn = defaultBusyFor(context);
      const busyRangesByDate = Object.fromEntries(dateKeys.map((key) => [key, busyFn(key)]));
      const slots = findAvailableScheduleSlots(dateKeys, busyRangesByDate, durationHours, context.now ?? new Date());
      return okResult(
        slots.length > 0 ? `找到 ${slots.length} 個可用時段。` : "找不到符合條件的空檔。",
        { slots },
      );
    },
  );

  server.registerTool(
    {
      name: "find_events_to_delete",
      description: "依關鍵字、日期或時段搜尋行事曆上符合刪除條件的候選行程（不直接刪除）。",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "使用者的刪除描述" },
        },
        required: ["query"],
      },
    },
    (args, context) => {
      const query = String(args.query ?? "");
      const items = (context.events ?? []).filter((item) => !item.masked);
      const found = findEventsToDelete(query, items, context.now ?? new Date());
      return okResult(
        found.length > 0 ? `找到 ${found.length} 筆符合的行程。` : "找不到符合的行程。",
        { candidates: found },
      );
    },
  );

  server.registerTool(
    {
      name: "get_current_date",
      description: "取得目前的日期與星期幾。",
      inputSchema: { type: "object", properties: {} },
    },
    (_args, context) => {
      const reply = getCurrentDateReply(context.now ?? new Date());
      return okResult(reply, { reply });
    },
  );

  server.registerTool(
    {
      name: "list_events",
      description: "查詢使用者目前行事曆上的行程，可依日期範圍或關鍵字篩選。",
      inputSchema: {
        type: "object",
        properties: {
          dateKeys: { type: "array", items: { type: "string" }, description: "要篩選的日期陣列（YYYY-MM-DD）" },
          keyword: { type: "string", description: "標題或類別關鍵字" },
        },
      },
    },
    (args, context) => {
      const dateKeys = Array.isArray(args.dateKeys) ? args.dateKeys.map(String) : null;
      const keyword = typeof args.keyword === "string" ? args.keyword.trim() : "";
      const events = (context.events ?? [])
        .filter((item) => !item.masked)
        .filter((item) => !dateKeys || dateKeys.length === 0 || dateKeys.includes(item.date))
        .filter((item) => !keyword || item.title.includes(keyword) || (item.category?.includes(keyword) ?? false))
        .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);

      const formatHour = (h: number) => {
        const mins = Math.round(h * 60);
        return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
      };
      const summary = events.length === 0
        ? "這個範圍內目前沒有任何行程。"
        : `共有 ${events.length} 個行程：\n${events.slice(0, 8).map((e) => `• ${e.date} ${formatHour(e.start)}–${formatHour(e.end)}｜${e.title}`).join("\n")}${events.length > 8 ? `\n（另有 ${events.length - 8} 筆行程）` : ""}`;

      return okResult(summary, { events });
    },
  );

  return server;
}
