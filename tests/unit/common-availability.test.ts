import { describe, expect, it } from "vitest";
import { findCommonAvailableRanges } from "../../lib/schedules";

describe("common availability calculation", () => {
  it("AC-4.2-1 returns intervals that are free for every member", () => {
    expect(findCommonAvailableRanges(
      [
        [{ start: 9, end: 11 }, { start: 16, end: 18 }],
        [{ start: 13, end: 15 }, { start: 17, end: 18 }],
      ],
      { start: 9, end: 18 },
      2,
    )).toEqual([{ start: 11, end: 13 }]);
  });

  it("AC-4.2-2 returns no interval when every candidate is blocked", () => {
    expect(findCommonAvailableRanges(
      [[{ start: 9, end: 18 }], [{ start: 9, end: 18 }]],
      { start: 9, end: 18 },
      1,
    )).toEqual([]);
  });

  it("AC-4.2-3 calculates availability for a single participating member", () => {
    expect(findCommonAvailableRanges(
      [[{ start: 12, end: 14 }]],
      { start: 9, end: 18 },
      2,
    )).toEqual([
      { start: 9, end: 12 },
      { start: 14, end: 18 },
    ]);
  });

  it("returns no common range when no member data is supplied", () => {
    expect(findCommonAvailableRanges([], { start: 6, end: 24 }, 1)).toEqual([]);
  });

  it("rejects zero, negative, and over-window requested durations", () => {
    const members = [[{ start: 10, end: 11 }]];
    expect(findCommonAvailableRanges(members, { start: 9, end: 12 }, 0)).toEqual([]);
    expect(findCommonAvailableRanges(members, { start: 9, end: 12 }, -1)).toEqual([]);
    expect(findCommonAvailableRanges(members, { start: 9, end: 12 }, 4)).toEqual([]);
  });
});
