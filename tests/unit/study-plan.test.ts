import { describe, expect, it } from "vitest";
import {
  canScheduleEntertainment,
  createStudyPlan,
  getEntertainmentBlockedMessage,
  PLAN_STRATEGY_LABELS,
  type StudyGoal,
} from "../../lib/study-plan";

const now = new Date(2026, 11, 4, 9); // 2026-12-04 09:00
const baseGoal: StudyGoal = {
  subject: "作業系統",
  examDateKey: "2026-12-18",
  topics: ["行程管理", "記憶體管理", "檔案系統"],
  sessionHours: 2,
};

function planOrThrow(goal: StudyGoal, busy = {}) {
  const result = createStudyPlan(goal, busy, now);
  if (!result.success) throw new Error(`plan failed: ${result.reason}`);
  return result.sessions;
}

const summarize = (sessions: ReturnType<typeof planOrThrow>) =>
  sessions.map((session) => [session.title, session.dateKey, session.start, session.end]);

describe("AI 管家讀書計畫策略", () => {
  it("AC-2.5-1 優先安排策略把各章節從今天起盡早排，每天一個，總複習留在考試前一天", () => {
    const sessions = planOrThrow({ ...baseGoal, mode: "parent" });

    expect(summarize(sessions)).toEqual([
      ["作業系統：行程管理", "2026-12-04", 9, 11],
      ["作業系統：記憶體管理", "2026-12-05", 8, 10],
      ["作業系統：檔案系統", "2026-12-06", 8, 10],
      ["作業系統：總複習", "2026-12-17", 8, 10],
    ]);
    expect(sessions.every((session) => session.locked)).toBe(true);
  });

  it("AC-2.5-2 平均分散策略（含未指定策略）維持往回推的排法", () => {
    const chill = planOrThrow({ ...baseGoal, mode: "chill" });
    const unspecified = planOrThrow(baseGoal);

    expect(summarize(chill)).toEqual([
      ["作業系統：行程管理", "2026-12-08", 8, 10],
      ["作業系統：記憶體管理", "2026-12-11", 8, 10],
      ["作業系統：檔案系統", "2026-12-14", 8, 10],
      ["作業系統：總複習", "2026-12-17", 8, 10],
    ]);
    expect(unspecified).toEqual(chill);
  });

  it("AC-2.5-3 優先安排策略也避開既有行程，且考試當天不排", () => {
    const busy = { "2026-12-05": [{ start: 8, end: 12 }] };
    const sessions = planOrThrow({ ...baseGoal, mode: "parent" }, busy);

    expect(sessions[1]).toMatchObject({ dateKey: "2026-12-05", start: 12, end: 14 });
    expect(sessions.every((session) => session.dateKey < "2026-12-18")).toBe(true);
  });

  it("每次時長未指定時，預設以一小時安排", () => {
    const result = createStudyPlan({ ...baseGoal, sessionHours: undefined }, {}, now);
    if (!result.success) throw new Error(`plan failed: ${result.reason}`);

    expect(result.sessions).toHaveLength(4);
    expect(result.sessions.every((session) => session.end - session.start === 1)).toBe(true);
  });

  it("AC-2.5-4 優先安排策略空檔不足時先回傳可行提案並回報缺少的小時數", () => {
    const result = createStudyPlan(
      {
        ...baseGoal,
        mode: "parent",
        examDateKey: "2026-12-06",
        topics: ["A", "B", "C", "D", "E"],
      },
      {},
      now,
    );

    expect(result).toMatchObject({ success: true, shortfallHours: 4 });
    if (result.success) expect(result.sessions.length).toBeGreaterThan(0);
  });

  it("AC-2.5-5 優先安排策略下還有沒念完的複習時，拒絕提議娛樂並指出該先念哪個", () => {
    const sessions = planOrThrow({ ...baseGoal, mode: "parent" });
    const check = canScheduleEntertainment("parent", sessions, [], {
      dateKey: "2026-12-07",
      start: 20,
      end: 22,
    });

    expect(check).toEqual({
      allowed: false,
      reason: "study-first",
      blockingTitles: ["作業系統：總複習"],
    });
    expect(getEntertainmentBlockedMessage(["作業系統：總複習"]))
      .toBe("先把「作業系統：總複習」念完再玩！");
  });

  it("AC-2.5-6 優先安排策略下，娛樂排在所有複習結束之後，或複習都已完成時可以提議", () => {
    const sessions = planOrThrow({ ...baseGoal, mode: "parent" });

    expect(canScheduleEntertainment("parent", sessions, [], {
      dateKey: "2026-12-17",
      start: 20,
      end: 22,
    })).toEqual({ allowed: true });
    expect(canScheduleEntertainment(
      "parent",
      sessions,
      sessions.map((session) => session.id),
      { dateKey: "2026-12-05", start: 20, end: 22 },
    )).toEqual({ allowed: true });
  });

  it("AC-2.5-7 平均分散策略不限制娛樂", () => {
    const sessions = planOrThrow(baseGoal);

    expect(canScheduleEntertainment("chill", sessions, [], {
      dateKey: "2026-12-05",
      start: 20,
      end: 22,
    })).toEqual({ allowed: true });
  });

  it("AC-2.5-8 讀書策略以排程方式顯示", () => {
    expect(PLAN_STRATEGY_LABELS).toEqual({ chill: "平均分散排程", parent: "優先安排讀書" });
  });
});