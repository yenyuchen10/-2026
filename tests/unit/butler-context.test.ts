import { afterEach, describe, expect, it, vi } from "vitest";
import { buildButlerContext } from "../../lib/schedules/butler-context";
import type { Category, GroupInfo, ScheduleItem } from "../../lib/schedules/types";

const item = (id: string, overrides: Partial<ScheduleItem> = {}): ScheduleItem => ({
  id,
  title: id,
  category: "Study",
  date: "2026-12-21",
  start: 8,
  end: 9,
  ...overrides,
});

const categories: Category[] = [{
  id: "study",
  name: "Study",
  color: "#000000",
  softColor: "#ffffff",
}];

afterEach(() => {
  vi.useRealTimers();
});

describe("Butler execution context", () => {
  it("AC-2.2-4 uses a fresh current time each time the context provider runs", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T09:00:00"));

    const getContext = buildButlerContext({
      weekDates: [new Date(2026, 11, 21)],
      categories,
      userItems: [],
      calendarItems: [],
      otherBusy: [],
      mode: "personal",
      currentUserId: "user-1",
      lockedIds: [],
      fixedIds: [],
    });
    const first = getContext();

    vi.setSystemTime(new Date("2026-12-21T10:00:00"));
    const second = getContext();

    expect(first.now?.getHours()).toBe(9);
    expect(second.now?.getHours()).toBe(10);
  });

  it("AC-2.2-1 keeps personal and fixed busy ranges filtered independently", () => {
    const calendarItems = [
      item("personal", { start: 8, end: 9 }),
      item("masked", { start: 9, end: 10, masked: true }),
      item("group", { start: 10, end: 11, group: true }),
      item("locked", { start: 11, end: 12 }),
    ];
    const getContext = buildButlerContext({
      weekDates: [new Date(2026, 11, 21)],
      categories,
      userItems: [item("locked-study"), item("plain", { start: 14, end: 15 })],
      calendarItems,
      otherBusy: [],
      mode: "personal",
      currentUserId: "user-1",
      lockedIds: ["locked-study", "locked"],
      fixedIds: [],
      includeStudySessions: true,
      includeFixedBusyFor: true,
      includeLockedEvents: true,
    });
    const context = getContext();

    expect(context.busyFor?.("2026-12-21")).toEqual([[
      { start: 8, end: 9 },
      { start: 10, end: 11 },
      { start: 11, end: 12 },
    ]]);
    expect(context.fixedBusyFor?.("2026-12-21")).toEqual([[
      { start: 10, end: 11 },
      { start: 11, end: 12 },
    ]]);
    expect(context.studySessions).toEqual([{
      id: "locked-study",
      title: "locked-study",
      category: "學習",
      dateKey: "2026-12-21",
      start: 8,
      end: 9,
      locked: true,
    }]);
    const events = context.events ?? [];
    expect(events.find(({ id }) => id === "locked-study")?.locked).toBe(true);
    expect(events.find(({ id }) => id === "plain")?.locked).toBe(false);
  });

  it("AC-4.3-1 uses the active group's shared and participating-member busy ranges", () => {
    const group: GroupInfo = { id: "group-1", name: "Study group", members: [] };
    const getContext = buildButlerContext({
      weekDates: [new Date(2026, 11, 21)],
      categories,
      userItems: [item("private", { start: 8, end: 9 })],
      calendarItems: [item("group-event", { group: true, groupId: "group-1", start: 9, end: 10 })],
      otherBusy: [item("member-busy", {
        group: true,
        groupId: "group-1",
        ownerId: "member-1",
        masked: true,
        start: 10,
        end: 11,
      })],
      mode: "group",
      activeGroup: group,
      currentUserId: "user-1",
      lockedIds: [],
      fixedIds: [],
      includeFixedBusyFor: true,
    });

    expect(getContext().busyFor?.("2026-12-21")).toEqual([
      [{ start: 9, end: 10 }, { start: 8, end: 9 }],
      [{ start: 9, end: 10 }, { start: 10, end: 11 }],
    ]);
    expect(getContext().fixedBusyFor?.("2026-12-21")).toEqual([
      [{ start: 9, end: 10 }, { start: 8, end: 9 }],
      [{ start: 9, end: 10 }, { start: 10, end: 11 }],
    ]);
  });

  it("AC-2.1-1 preserves the quick-study context shape without optional context fields", () => {
    const userItems = [item("locked-study"), item("plain", { start: 14, end: 15 })];
    const context = buildButlerContext({
      weekDates: [new Date(2026, 11, 21)],
      categories,
      userItems,
      calendarItems: [],
      otherBusy: [],
      mode: "personal",
      currentUserId: "user-1",
      lockedIds: ["locked-study"],
      fixedIds: [],
    })();

    expect(context.events).toEqual(userItems);
    expect("studySessions" in context).toBe(false);
    expect("fixedBusyFor" in context).toBe(false);
    expect("defaultTitle" in context).toBe(false);
  });
});
