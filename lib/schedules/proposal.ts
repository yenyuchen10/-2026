import { getDateKey, parseDateKey } from "../calendar";
import { resolveSchedulingCategory } from "../ai-scheduling";
import {
  findAvailableRanges,
  hasTimeConflict,
  isPastSchedule,
  isValidTimeRange,
  type TimeRange,
} from "./index";
import type {
  GroupInfo,
  LongRepeatSeries,
  Proposal,
  RescheduleMove,
  ScheduleItem,
} from "./types";

type OtherBusyItem = ScheduleItem & { groupId?: string; ownerId?: string };

export function getProposalSignature(items: Proposal[]) {
  return JSON.stringify(items.map((item) => ({
    title: item.title,
    category: item.category,
    date: item.date,
    start: item.start,
    end: item.end,
    groupId: item.groupId,
  })));
}

export function getGroupBusyRanges(
  date: string,
  group: GroupInfo | undefined,
  currentUserId: string,
  otherBusy: OtherBusyItem[],
  calendarItems: ScheduleItem[],
  userItems: ScheduleItem[],
): TimeRange[][] {
  if (!group) return [];

  // 自己的私人行程永遠只供自己排程使用；其他成員只有在開啟分享後
  // 才會由 app_group_busy RPC 回傳，且前端只會拿到遮罩後的時間。
  const participatingMemberIds = new Set<string>([currentUserId]);
  for (const item of otherBusy) {
    if (item.date === date && item.groupId === group.id && item.ownerId) {
      participatingMemberIds.add(item.ownerId);
    }
  }

  const groupEventRanges = calendarItems
    .filter((item) => item.date === date && item.group && item.groupId === group.id)
    .map(({ start, end }) => ({ start, end }));

  return [...participatingMemberIds].map((memberId) => {
    const personalRanges = memberId === currentUserId
      ? userItems
          .filter((item) => item.date === date && !item.group && !item.masked)
          .map(({ start, end }) => ({ start, end }))
      : otherBusy
          .filter((item) => item.date === date && item.groupId === group.id && item.ownerId === memberId)
          .map(({ start, end }) => ({ start, end }));

    return [...groupEventRanges, ...personalRanges];
  });
}

export function hasProposalConflict(
  suggestion: Proposal,
  input: {
    now: Date;
    groups: GroupInfo[];
    currentUserId: string;
    otherBusy: OtherBusyItem[];
    calendarItems: ScheduleItem[];
    userItems: ScheduleItem[];
  },
) {
  if (isPastSchedule(suggestion.date, suggestion.start, input.now)) return true;
  const existingRanges = suggestion.group
    ? getGroupBusyRanges(
      suggestion.date,
      input.groups.find((group) => group.id === suggestion.groupId),
      input.currentUserId,
      input.otherBusy,
      input.calendarItems,
      input.userItems,
    )
    : [input.calendarItems
      .filter((item) => item.date === suggestion.date && !item.masked)
      .map(({ start, end }) => ({ start, end }))];
  return existingRanges.some((ranges) => hasTimeConflict(
    { start: suggestion.start, end: suggestion.end },
    ranges,
  ));
}

export function getLongRepeatSeries(items: Proposal[]) {
  const candidates = new Map<string, { indices: number[]; items: Proposal[] }>();
  items.forEach((item, index) => {
    if (!item.repeatSeriesId) return;
    const current = candidates.get(item.repeatSeriesId) ?? { indices: [], items: [] };
    current.indices.push(index);
    current.items.push(item);
    candidates.set(item.repeatSeriesId, current);
  });

  const groups = new Map<string, LongRepeatSeries>();
  for (const [id, candidate] of candidates) {
    const ordered = candidate.items
      .map((item, index) => ({ item, index: candidate.indices[index] }))
      .sort((left, right) => left.item.date.localeCompare(right.item.date));
    const firstDate = parseDateKey(ordered[0].item.date);
    const consecutive = ordered.every(({ item }, index) => {
      const expected = new Date(firstDate);
      expected.setDate(expected.getDate() + index);
      return getDateKey(expected) === item.date;
    });
    const sameSchedule = ordered.every(({ item }) => (
      item.title === ordered[0].item.title
      && item.category === ordered[0].item.category
      && item.start === ordered[0].item.start
      && item.end === ordered[0].item.end
    ));
    if (!consecutive || !sameSchedule) continue;
    groups.set(id, {
      id,
      indices: ordered.map(({ index }) => index),
      items: ordered.map(({ item }) => item),
    });
  }
  return groups;
}

export function updateRepeatSeriesDates(
  current: Proposal[] | null,
  seriesId: string,
  startDate: string,
  endDate: string,
  changedBound: "start" | "end",
): { kind: "unchanged" } | { kind: "repeat-limit" } | { kind: "updated"; proposals: Proposal[] | null } {
  if (!startDate || !endDate) return { kind: "unchanged" };
  const normalizedStart = startDate > endDate && changedBound === "end" ? endDate : startDate;
  const normalizedEnd = endDate < startDate && changedBound === "start" ? startDate : endDate;
  const dates: string[] = [];
  for (let date = parseDateKey(normalizedStart); getDateKey(date) <= normalizedEnd; date.setDate(date.getDate() + 1)) {
    dates.push(getDateKey(date));
    if (dates.length > 365) return { kind: "repeat-limit" };
  }
  if (!current) return { kind: "updated", proposals: null };
  const base = current.find((item) => item.repeatSeriesId === seriesId);
  if (!base) return { kind: "updated", proposals: current };
  const updated = dates.map((date) => ({ ...base, date }));
  return {
    kind: "updated",
    proposals: [...current.filter((item) => item.repeatSeriesId !== seriesId), ...updated]
      .sort((left, right) => left.date.localeCompare(right.date) || left.start - right.start),
  };
}

export function getConflictingItems(items: Proposal[], calendarItems: ScheduleItem[]) {
  const conflicts = new Map<string, ScheduleItem>();
  for (const suggestion of items) {
    for (const item of calendarItems) {
      if (item.date === suggestion.date && !item.masked
        && hasTimeConflict(suggestion, [{ start: item.start, end: item.end }])) {
        conflicts.set(item.id, item);
      }
    }
  }
  return [...conflicts.values()];
}

export function getSchedulingConflicts(
  items: Proposal[],
  mode: "personal" | "group",
  calendarItems: ScheduleItem[],
  activeGroupId: string | null,
) {
  if (mode === "personal") return getConflictingItems(items, calendarItems);
  const conflicts = new Map<string, ScheduleItem>();
  for (const suggestion of items) {
    for (const item of calendarItems) {
      const relevant = item.masked
        ? item.groupId === activeGroupId
        : item.group && item.groupId === activeGroupId;
      if (relevant && item.date === suggestion.date
        && hasTimeConflict(suggestion, [{ start: item.start, end: item.end }])) {
        conflicts.set(item.id, item);
      }
    }
  }
  return [...conflicts.values()];
}

export function getNearTermAlternatives(
  preferred: Proposal[],
  input: {
    now: Date;
    todayKey: string;
    mode: "personal" | "group";
    activeGroup: GroupInfo | undefined;
    currentUserId: string;
    userItems: ScheduleItem[];
    otherBusy: OtherBusyItem[];
    calendarItems: ScheduleItem[];
  },
) {
  const alternatives: { proposalIndex: number; proposal: Proposal }[] = [];
  const nowHour = input.now.getHours() + input.now.getMinutes() / 60;
  for (let proposalIndex = 0; proposalIndex < preferred.length; proposalIndex += 1) {
    const item = preferred[proposalIndex];
    if (getSchedulingConflicts([item], input.mode, input.calendarItems, input.activeGroup?.id ?? null).length === 0) continue;
    const duration = item.end - item.start;
    for (let offset = 0; offset < 2; offset += 1) {
      const date = new Date(parseDateKey(input.todayKey));
      date.setDate(date.getDate() + offset);
      const dateKey = getDateKey(date);
      const busy = input.mode === "group"
        ? getGroupBusyRanges(
          dateKey,
          input.activeGroup,
          input.currentUserId,
          input.otherBusy,
          input.calendarItems,
          input.userItems,
        ).flat()
        : input.calendarItems
          .filter((entry) => entry.date === dateKey && !entry.masked)
          .map(({ start, end }) => ({ start, end }));
      const otherProposals = preferred
        .filter((_, index) => index !== proposalIndex)
        .filter((entry) => entry.date === dateKey)
        .map(({ start, end }) => ({ start, end }));
      const occupied = [...busy, ...otherProposals];
      const dayStart = dateKey === input.todayKey ? Math.max(6, nowHour) : 6;
      const windows = [
        { start: Math.max(8, dayStart), end: 24 },
        { start: dayStart, end: 24 },
      ];
      let slots: TimeRange[] = [];
      for (const window of windows) {
        slots = findAvailableRanges(occupied, window, duration)
          .map((slot) => {
            const start = Math.ceil(slot.start * 2) / 2;
            return { start, end: start + duration, availableUntil: slot.end };
          })
          .filter((slot) => slot.end <= slot.availableUntil
            && slot.end <= 24
            && slot.end <= window.end
            && !isPastSchedule(dateKey, slot.start, input.now));
        if (slots.length > 0) break;
      }
      for (const slot of slots.slice(0, 3)) {
        alternatives.push({
          proposalIndex,
          proposal: { ...item, date: dateKey, start: slot.start, end: slot.end },
        });
      }
    }
  }
  return alternatives;
}

export function findRescheduleMoves(
  items: Proposal[],
  conflicts: ScheduleItem[],
  calendarItems: ScheduleItem[],
  todayKey: string,
  now: Date,
): RescheduleMove[] | null {
  const conflictIds = new Set(conflicts.map((item) => item.id));
  const deadline = items.reduce((latest, item) => item.date > latest ? item.date : latest, todayKey);
  const deadlineDate = parseDateKey(deadline);
  const dates: string[] = [];
  for (let date = parseDateKey(todayKey); date <= deadlineDate; date.setDate(date.getDate() + 1)) {
    dates.push(getDateKey(date));
  }
  const priority = (item: ScheduleItem) => {
    const category = resolveSchedulingCategory(`${item.category} ${item.title}`);
    return category === "學習" ? 3 : category === "工作" ? 2 : 1;
  };
  const orderedConflicts = [...conflicts].sort((left, right) => (
    priority(right) - priority(left) || left.date.localeCompare(right.date) || left.start - right.start
  ));
  const movements: RescheduleMove[] = [];
  const proposalRanges = new Map<string, TimeRange[]>();
  for (const item of items) {
    proposalRanges.set(item.date, [
      ...(proposalRanges.get(item.date) ?? []),
      { start: item.start, end: item.end },
    ]);
  }

  for (const item of orderedConflicts) {
    const duration = item.end - item.start;
    let movement: RescheduleMove | undefined;
    for (const date of dates) {
      const busy = calendarItems
        .filter((entry) => entry.date === date && !entry.masked && !conflictIds.has(entry.id))
        .map(({ start, end }) => ({ start, end }));
      const alreadyMoved = movements
        .filter((entry) => entry.date === date)
        .map(({ start, end }) => ({ start, end }));
      const dayStart = date === todayKey
        ? Math.max(6, now.getHours() + now.getMinutes() / 60)
        : 6;
      const occupied = [...busy, ...(proposalRanges.get(date) ?? []), ...alreadyMoved];
      const slot = findAvailableRanges(occupied, { start: Math.max(8, dayStart), end: 24 }, duration)[0]
        ?? findAvailableRanges(occupied, { start: dayStart, end: 24 }, duration)[0];
      if (slot) {
        movement = { item, date, start: slot.start, end: slot.start + duration };
        break;
      }
    }
    if (!movement) return null;
    movements.push(movement);
  }
  return movements;
}

export type ProposalValidationInput = {
  proposal: Proposal[];
  confirmedSignatures: ReadonlySet<string>;
  replacementTarget: ScheduleItem | null;
  calendarItems: ScheduleItem[];
  mode: "personal" | "group";
  activeGroupId: string | null;
  currentUserId: string;
  groups: GroupInfo[];
  userItems: ScheduleItem[];
  otherBusy: OtherBusyItem[];
  lockedIds: string[];
  todayKey: string;
  now: Date;
  dayStart: number;
};

export type ProposalValidationResult =
  | { kind: "already-confirmed"; signature: string }
  | { kind: "invalid-time" }
  | { kind: "past-time" }
  | { kind: "conflict" }
  | { kind: "replace-conflict"; signature: string; target: ScheduleItem; proposal: Proposal }
  | { kind: "needs-reschedule"; signature: string; movements: RescheduleMove[] }
  | { kind: "reschedule-unavailable"; days: number; conflicts: ScheduleItem[] }
  | { kind: "save"; signature: string };

export function validateProposalForSave(input: ProposalValidationInput): ProposalValidationResult {
  const { proposal } = input;
  const signature = getProposalSignature(proposal);
  if (input.confirmedSignatures.has(signature)) {
    return { kind: "already-confirmed", signature };
  }

  if (proposal.some((item) => !item.date || !isValidTimeRange(item) || item.start < input.dayStart || item.end > 24)) {
    return { kind: "invalid-time" };
  }
  if (proposal.some((item) => isPastSchedule(item.date, item.start, input.now))) {
    return { kind: "past-time" };
  }
  if (input.replacementTarget) {
    const conflicts = getConflictingItems(proposal, input.calendarItems);
    if (proposal.length === 1 && conflicts.length === 1 && conflicts[0].id === input.replacementTarget.id) {
      if (input.replacementTarget.group || input.replacementTarget.masked) {
        return { kind: "conflict" };
      }
      return {
        kind: "replace-conflict",
        signature,
        target: input.replacementTarget,
        proposal: proposal[0],
      };
    }
    if (conflicts.length > 0) return { kind: "conflict" };
  }
  const hasConflict = proposal.some((item, index) => hasProposalConflict(item, {
    now: input.now,
    groups: input.groups,
    currentUserId: input.currentUserId,
    otherBusy: input.otherBusy,
    calendarItems: input.calendarItems,
    userItems: input.userItems,
  }) || proposal.slice(index + 1).some((other) => (
    other.date === item.date && hasTimeConflict(item, [other])
  )));
  if (hasConflict) {
    const conflicts = getConflictingItems(proposal, input.calendarItems);
    if (proposal.some((item) => item.group)
      || !proposal.some((item) => item.locked)
      || conflicts.length === 0
      || conflicts.some((item) => item.group || input.lockedIds.includes(item.id))) {
      return { kind: "conflict" };
    }
    const movements = findRescheduleMoves(
      proposal,
      conflicts,
      input.calendarItems,
      input.todayKey,
      input.now,
    );
    if (!movements) {
      const deadline = proposal.reduce((latest, item) => item.date > latest ? item.date : latest, input.todayKey);
      const days = Math.max(0, Math.round(
        (parseDateKey(deadline).getTime() - parseDateKey(input.todayKey).getTime()) / 86_400_000,
      ));
      return { kind: "reschedule-unavailable", days, conflicts };
    }
    return { kind: "needs-reschedule", signature, movements };
  }
  return { kind: "save", signature };
}
