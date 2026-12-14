import { describe, expect, it } from "vitest";
import {
  hasTimeConflict,
  isPastSchedule,
  isValidTimeRange,
  validateEventInput,
  isValidCategoryName,
  isValidHexColor,
  findCommonAvailableRanges,
  viewScheduleForMember,
} from "../../lib/schedules";

describe("schedule time rules", () => {
  it("AC-1.2-1 accepts a valid event title and time range", () => {
    expect(validateEventInput("  完成介面提案  ", { start: 10, end: 11 })).toEqual({
      title: "完成介面提案",
      range: { start: 10, end: 11 },
    });
  });

  it("AC-1.2-2 throws for a blank event title", () => {
    expect(() => validateEventInput("   ", { start: 10, end: 11 }))
      .toThrow("請輸入標題");
  });

  it("AC-1.2-3 rejects an end time equal to or earlier than the start", () => {
    expect(isValidTimeRange({ start: 10, end: 10 })).toBe(false);
    expect(isValidTimeRange({ start: 11, end: 10 })).toBe(false);
    expect(() => validateEventInput("讀書", { start: 11, end: 10 }))
      .toThrow("結束時間必須晚於開始時間");
  });

  it("AC-1.2-6 rejects past dates and past start times today", () => {
    const now = new Date(2026, 10, 16, 12, 30);

    expect(isPastSchedule("2026-11-15", 23, now)).toBe(true);
    expect(isPastSchedule("2026-11-16", 12, now)).toBe(true);
    expect(isPastSchedule("2026-11-16", 12.5, now)).toBe(false);
    expect(isPastSchedule("2026-11-17", 0, now)).toBe(false);
  });

  it("AC-1.4-1 allows moving an event to a free interval", () => {
    expect(hasTimeConflict(
      { start: 13, end: 14 },
      [{ start: 9, end: 10 }, { start: 11, end: 12 }],
    )).toBe(false);
  });

  it("AC-1.4-2 detects overlapping intervals", () => {
    expect(hasTimeConflict(
      { start: 9.5, end: 10.5 },
      [{ start: 9, end: 10 }],
    )).toBe(true);
  });

  it("AC-1.4-3 allows adjacent intervals", () => {
    expect(hasTimeConflict(
      { start: 10, end: 11 },
      [{ start: 9, end: 10 }],
    )).toBe(false);
  });
});


  isValidCategoryName,
  isValidHexColor,
} from "../../lib/schedules";

describe("custom schedule categories", () => {
  it("AC-1.3-1 accepts a unique category name and valid hex color", () => {
    expect(isValidCategoryName("運動", ["學習", "工作", "娛樂"])).toBe(true);
    expect(isValidHexColor("#b16bd4")).toBe(true);
  });

  it("AC-1.3-2 rejects a blank category name", () => {
    expect(isValidCategoryName("   ", ["學習"])).toBe(false);
  });

  it("AC-1.3-3 rejects duplicate names", () => {
    expect(isValidCategoryName("運動", ["運動", "學習"])).toBe(false);
  });

  it("AC-1.3-4 rejects invalid hex colors", () => {
    expect(isValidHexColor("藍色")).toBe(false);
    expect(isValidHexColor("#123")).toBe(false);
  });

  it("AC-1.3-2 enforces the category name length boundary", () => {
    expect(isValidCategoryName("a".repeat(50), [], 50)).toBe(true);
    expect(isValidCategoryName("a".repeat(51), [], 50)).toBe(false);
  });
});


describe("common availability matrix", () => {
  it("AC-4.2-1 marks only ranges free from every member", () => {
    expect(findCommonAvailableRanges(
      [
        [{ start: 9, end: 11 }, { start: 16, end: 18 }],
        [{ start: 13, end: 15 }, { start: 17, end: 18 }],
      ],
      { start: 9, end: 18 },
      2,
    )).toEqual([
      { start: 11, end: 13 },
    ]);
  });

  it("AC-4.2-2 returns no ranges when no continuous free interval remains", () => {
    expect(findCommonAvailableRanges(
      [[{ start: 9, end: 18 }], [{ start: 9, end: 18 }]],
      { start: 9, end: 18 },
      2,
    )).toEqual([]);
  });

  it("AC-4.2-3 shows one member's available ranges", () => {
    expect(findCommonAvailableRanges(
      [[{ start: 12, end: 14 }]],
      { start: 9, end: 18 },
      2,
    )).toEqual([
      { start: 9, end: 12 },
      { start: 14, end: 18 },
    ]);
  });
});


describe("group schedule privacy", () => {
  const memberIds = ["member-a", "member-b"];
  const privateSchedule = {
    id: "private-1",
    title: "家庭私事",
    category: "娛樂",
    notes: "機密備註",
  };

  it("AC-4.1-1 masks title, category, and notes for another member", () => {
    const visible = viewScheduleForMember(
      privateSchedule,
      "member-b",
      "member-a",
      memberIds,
    );

    expect(visible).toEqual({
      id: "private-1",
      title: "忙碌中",
      category: "忙碌中",
    });
  });

  it("AC-4.1-2 returns full information for a public-to-group schedule", () => {
    expect(viewScheduleForMember(
      { ...privateSchedule, publicToGroup: true },
      "member-b",
      "member-a",
      memberIds,
    )).toEqual({
      id: "private-1",
      title: "家庭私事",
      category: "娛樂",
      notes: "機密備註",
    });
  });

  it("AC-4.1-3 returns full information to the owner", () => {
    expect(viewScheduleForMember(
      privateSchedule,
      "member-a",
      "member-a",
      memberIds,
    )).toEqual(privateSchedule);
  });

  it("AC-4.1-4 returns no schedule data to a non-member", () => {
    expect(viewScheduleForMember(
      privateSchedule,
      "outsider",
      "member-a",
      memberIds,
    )).toBeNull();
  });
});