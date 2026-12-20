import { getDateKey } from "../calendar";
import { isGroupScheduleShortcut, type SchedulingProposal } from "../ai-scheduling";
import { planFromMessage, type ButlerResult } from "../ai-butler";
import type { McpExecutionContext } from "../mcp/types";
import type { StudySession } from "../study-plan";
import { getGroupBusyRanges } from "./proposal";
import type { AssistantScope, ButlerRequest, Category, GroupInfo, Proposal, ScheduleItem } from "./types";

type ButlerContextInput = {
  weekDates: Date[];
  categories: Category[];
  userItems: ScheduleItem[];
  calendarItems: ScheduleItem[];
  otherBusy: ScheduleItem[];
  mode: AssistantScope;
  activeGroup?: GroupInfo;
  currentUserId: string;
  lockedIds: string[];
  fixedIds: string[];
  text?: string;
  includeLockedEvents?: boolean;
  includeStudySessions?: boolean;
  includeFixedBusyFor?: boolean;
  includeDefaultTitle?: boolean;
};

export function buildButlerContext(input: ButlerContextInput): () => McpExecutionContext {
  const isGroupMode = input.mode === "group";
  const studySessions: StudySession[] | undefined = input.includeStudySessions
    ? input.userItems
      .filter((item) => input.lockedIds.includes(item.id)
        && !input.fixedIds.includes(item.id)
        && !item.group
        && !item.masked)
      .map((item) => ({
        id: item.id,
        title: item.title,
        category: "學習",
        dateKey: item.date,
        start: item.start,
        end: item.end,
        locked: true,
      }))
    : undefined;

  const groupBusyFor = (dateKey: string) => getGroupBusyRanges(
    dateKey,
    input.activeGroup,
    input.currentUserId,
    input.otherBusy,
    input.calendarItems,
    input.userItems,
  );
  const personalBusyFor = (dateKey: string) => [input.calendarItems
    .filter((item) => item.date === dateKey && !item.masked)
    .map(({ start, end }) => ({ start, end }))];

  return () => ({
    now: new Date(),
    viewDateKeys: input.weekDates.map(getDateKey),
    categoryNames: input.categories.map((item) => item.name),
    ...(input.includeLockedEvents
      ? { events: input.userItems.map((item) => ({ ...item, locked: input.lockedIds.includes(item.id) })) }
      : { events: input.userItems }),
    busyFor: (dateKey) => (isGroupMode ? groupBusyFor(dateKey) : personalBusyFor(dateKey)),
    ...(input.includeStudySessions ? { studySessions } : {}),
    ...(input.includeFixedBusyFor ? {
      fixedBusyFor: (dateKey: string) => (
        isGroupMode
          ? groupBusyFor(dateKey)
          : [input.calendarItems
            .filter((item) => item.date === dateKey
              && !item.masked
              && (item.group || input.lockedIds.includes(item.id)))
            .map(({ start, end }) => ({ start, end }))]
      ),
    } : {}),
    ...(input.includeDefaultTitle
      ? { defaultTitle: isGroupMode && input.text && isGroupScheduleShortcut(input.text) ? "小組會議" : undefined }
      : {}),
  });
}

type ButlerPlanningInput = {
  weekDates: Date[];
  categories: Category[];
  calendarItems: ScheduleItem[];
  userItems: ScheduleItem[];
  otherBusy: ScheduleItem[];
  activeGroup?: GroupInfo;
  currentUserId: string;
  mode: AssistantScope;
  lockedIds: string[];
  now: Date;
};

export function buildPlan(
  text: string,
  rejected: ButlerRequest["rejected"],
  input: ButlerPlanningInput,
): ButlerResult {
  const isGroupMode = input.mode === "group";
  const getFixedBusyFor = (dateKey: string) => {
    if (isGroupMode) {
      return getGroupBusyRanges(
        dateKey,
        input.activeGroup,
        input.currentUserId,
        input.otherBusy,
        input.calendarItems,
        input.userItems,
      );
    }
    return [input.calendarItems
      .filter((item) => item.date === dateKey
        && !item.masked
        && (item.group || input.lockedIds.includes(item.id)))
      .map(({ start, end }) => ({ start, end }))];
  };
  return planFromMessage(text, {
    viewDateKeys: input.weekDates.map(getDateKey),
    busyFor: (dateKey) => {
      const skipped = rejected.filter((item) => item.date === dateKey);
      const members = isGroupMode
        ? getGroupBusyRanges(
          dateKey,
          input.activeGroup,
          input.currentUserId,
          input.otherBusy,
          input.calendarItems,
          input.userItems,
        )
        : [input.calendarItems
          .filter((item) => item.date === dateKey && !item.masked)
          .map(({ start, end }) => ({ start, end }))];
      return (members.length ? members : [[]]).map((ranges) => [...ranges, ...skipped]);
    },
    fixedBusyFor: (dateKey) => {
      const skipped = rejected.filter((item) => item.date === dateKey);
      const members = getFixedBusyFor(dateKey);
      return (members.length ? members : [[]]).map((ranges) => [...ranges, ...skipped]);
    },
    categoryNames: input.categories.map((item) => item.name),
    defaultTitle: isGroupMode && isGroupScheduleShortcut(text) ? "小組會議" : undefined,
    now: input.now,
  });
}

export function buildPreferredPlan(text: string, input: ButlerPlanningInput): ButlerResult {
  const isGroupMode = input.mode === "group";
  return planFromMessage(text, {
    viewDateKeys: input.weekDates.map(getDateKey),
    busyFor: () => [[]],
    fixedBusyFor: () => [[]],
    categoryNames: input.categories.map((item) => item.name),
    defaultTitle: isGroupMode && isGroupScheduleShortcut(text) ? "小組會議" : undefined,
    now: input.now,
  });
}

export function toProposals(items: SchedulingProposal[], input: {
  mode: AssistantScope;
  categories: Category[];
  activeGroup?: GroupInfo;
}): Proposal[] {
  const isGroupMode = input.mode === "group";
  return items.map((item) => ({
    ...item,
    category: isGroupMode ? "小組行程"
      : input.categories.some((entry) => entry.name === item.category)
        ? item.category
        : input.categories[0]?.name ?? item.category,
    group: isGroupMode,
    groupId: isGroupMode ? input.activeGroup?.id : undefined,
    locked: item.locked,
  }));
}
