import { describe, expect, it } from "vitest";
import {
  findRescheduleMoves,
  getConflictingItems,
  getGroupBusyRanges,
  getLongRepeatSeries,
  getNearTermAlternatives,
  getProposalSignature,
  getSchedulingConflicts,
  updateRepeatSeriesDates,
  validateProposalForSave,
} from "../../lib/schedules/proposal";
import type { GroupInfo, Proposal, ScheduleItem } from "../../lib/schedules/types";

const proposal = (overrides: Partial<Proposal> = {}): Proposal => ({
  title: "複習微積分",
  category: "學習",
  date: "2026-12-21",
  start: 10,
  end: 11,
  ...overrides,
});

const scheduleItem = (overrides: Partial<ScheduleItem> = {}): ScheduleItem => ({
  id: "event-1",
  title: "既有行程",
  category: "工作",
  date: "2026-12-21",
  start: 10,
  end: 11,
  ...overrides,
});

const validationInput = (overrides: Partial<Parameters<typeof validateProposalForSave>[0]> = {}) => ({
  proposal: [proposal()],
  confirmedSignatures: new Set<string>(),
  replacementTarget: null,
  calendarItems: [],
  mode: "personal" as const,
  activeGroupId: null,
  currentUserId: "user-1",
  groups: [],
  userItems: [],
  otherBusy: [],
  lockedIds: [],
  todayKey: "2026-12-20",
  now: new Date("2026-12-20T09:00:00"),
  dayStart: 6,
  ...overrides,
});

describe("proposal conflict calculations", () => {
  it("AC-2.3-1 allows a valid proposal to proceed to persistence", () => {
    expect(validateProposalForSave(validationInput())).toEqual({
      kind: "save",
      signature: getProposalSignature([proposal()]),
    });
  });

  it("AC-2.3-3 rejects a proposal when a new overlapping event exists", () => {
    expect(validateProposalForSave(validationInput({
      calendarItems: [scheduleItem()],
    }))).toEqual({ kind: "conflict" });
  });

  it("AC-1.2-6 rejects past schedules and times before the earliest schedulable time", () => {
    expect(validateProposalForSave(validationInput({
      proposal: [proposal({ start: 5, end: 6 })],
    }))).toEqual({ kind: "invalid-time" });
    expect(validateProposalForSave(validationInput({
      proposal: [proposal({ date: "2026-12-19" })],
    }))).toEqual({ kind: "past-time" });
  });

  it("AC-1.4-2 detects overlapping items on the same day and ignores adjacent or masked items", () => {
    const conflicts = getConflictingItems(
      [proposal()],
      [
        scheduleItem({ id: "overlap" }),
        scheduleItem({ id: "adjacent", start: 11, end: 12 }),
        scheduleItem({ id: "masked", masked: true }),
        scheduleItem({ id: "different-day", date: "2026-12-22" }),
      ],
    );

    expect(conflicts).toEqual([scheduleItem({ id: "overlap" })]);
  });

  it("AC-2.3-3 includes only conflicts in the active group's schedule", () => {
    const conflicts = getSchedulingConflicts(
      [proposal({ group: true, groupId: "group-a" })],
      "group",
      [
        scheduleItem({ id: "active-member-busy", groupId: "group-a", masked: true }),
        scheduleItem({ id: "other-group-busy", groupId: "group-b", masked: true }),
        scheduleItem({ id: "active-group-event", group: true, groupId: "group-a" }),
        scheduleItem({ id: "personal-event" }),
      ],
      "group-a",
    );

    expect(conflicts.map((item) => item.id)).toEqual(["active-member-busy", "active-group-event"]);
  });

  it("AC-2.3-3 moves a conflicting item to the earliest available time before its deadline", () => {
    const blocked = scheduleItem({ id: "conflict" });
    const moves = findRescheduleMoves(
      [proposal({ date: "2026-12-21", start: 10, end: 11, locked: true })],
      [blocked],
      [blocked],
      "2026-12-21",
      new Date("2026-12-21T09:00:00"),
    );

    expect(moves).toEqual([{
      item: blocked,
      date: "2026-12-21",
      start: 9,
      end: 10,
    }]);
  });

  it("AC-2.3-5 finds nearby alternatives without overlapping existing events", () => {
    const conflictingProposal = proposal();
    const alternatives = getNearTermAlternatives([conflictingProposal], {
      now: new Date("2026-12-21T09:00:00"),
      todayKey: "2026-12-21",
      mode: "personal",
      activeGroup: undefined,
      currentUserId: "user-1",
      userItems: [],
      otherBusy: [],
      calendarItems: [scheduleItem()],
    });

    expect(alternatives.map(({ proposal: item }) => ({
      date: item.date,
      start: item.start,
      end: item.end,
    }))).toEqual([
      { date: "2026-12-21", start: 9, end: 10 },
      { date: "2026-12-21", start: 11, end: 12 },
      { date: "2026-12-22", start: 8, end: 9 },
    ]);
  });

  it("AC-2.1-5 identifies matching consecutive entries and updates the series date range", () => {
    const items = [
      proposal({ date: "2026-12-23", repeatSeriesId: "series-1" }),
      proposal({ date: "2026-12-21", repeatSeriesId: "series-1" }),
      proposal({ date: "2026-12-22", repeatSeriesId: "series-1" }),
    ];
    const series = getLongRepeatSeries(items);

    expect(series.get("series-1")).toEqual({
      id: "series-1",
      indices: [1, 2, 0],
      items: [items[1], items[2], items[0]],
    });
    expect(updateRepeatSeriesDates(items, "series-1", "2026-12-24", "2026-12-26", "end")).toEqual({
      kind: "updated",
      proposals: [
        { ...items[1], date: "2026-12-24" },
        { ...items[1], date: "2026-12-25" },
        { ...items[1], date: "2026-12-26" },
      ],
    });
  });

  it("AC-2.3-3 includes the current user's private schedule in group busy ranges", () => {
    const group: GroupInfo = { id: "group-a", name: "Study group", members: [] };
    const currentUserItem = scheduleItem({ id: "private", groupId: undefined });
    expect(getGroupBusyRanges(
      "2026-12-21",
      group,
      "user-1",
      [],
      [],
      [currentUserItem],
    )).toEqual([[{ start: 10, end: 11 }]]);
  });

  it("AC-2.1-5 rejects repeat ranges that exceed 365 dates without changing proposals", () => {
    const current = [proposal({ repeatSeriesId: "series-1" })];
    expect(updateRepeatSeriesDates(current, "series-1", "2026-01-01", "2027-01-01", "end"))
      .toEqual({ kind: "repeat-limit" });
  });

  it("AC-2.3-1 signs only the proposal fields used to detect duplicate confirmation", () => {
    expect(getProposalSignature([proposal({ fixed: true, locked: true })]))
      .toBe('[{"title":"複習微積分","category":"學習","date":"2026-12-21","start":10,"end":11}]');
  });
});
