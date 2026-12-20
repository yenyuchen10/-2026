import { getDateKey } from "@/lib/calendar";
import type { GroupInfo, ScheduleItem } from "@/lib/schedules/types";

export type GroupMembershipRow = {
  group_id: string;
  group_name: string;
  member_id: string;
  member_name: string;
};

export type GroupEventRow = {
  id: string;
  group_id: string;
  title: string;
  start_at: string;
  end_at: string;
};

export type GroupBusyRow = {
  busy_id: string;
  member_id: string;
  busy_start: string;
  busy_end: string;
};

export type MemberColorRow = {
  user_id: string;
  color: string;
};

export function mapGroupMemberships(rows: GroupMembershipRow[] | null): GroupInfo[] {
  const loaded = new Map<string, GroupInfo>();
  for (const row of rows ?? []) {
    const group = loaded.get(row.group_id) ?? { id: row.group_id, name: row.group_name, members: [] };
    group.members.push({ id: row.member_id, name: row.member_name });
    loaded.set(row.group_id, group);
  }
  return [...loaded.values()];
}

export function mapGroupEvents(rows: GroupEventRow[] | null): ScheduleItem[] {
  return (rows ?? []).map((row) => {
    const startDate = new Date(row.start_at);
    const startHour = startDate.getHours() + startDate.getMinutes() / 60;
    return {
      id: row.id,
      title: row.title,
      category: "小組行程",
      date: getDateKey(startDate),
      start: startHour,
      end: startHour + (new Date(row.end_at).getTime() - startDate.getTime()) / 3_600_000,
      group: true,
      groupId: row.group_id,
    };
  });
}

export function mapOtherBusy(
  rows: GroupBusyRow[],
  currentUserId: string,
  activeGroupId: string,
): ScheduleItem[] {
  return rows.filter((row) => row.member_id !== currentUserId).map((row) => {
    const startDate = new Date(row.busy_start);
    const start = startDate.getHours() + startDate.getMinutes() / 60;
    return {
      id: `busy-${row.busy_id}`, title: "忙碌中", category: "忙碌中", date: getDateKey(startDate),
      start, end: start + (new Date(row.busy_end).getTime() - startDate.getTime()) / 3_600_000,
      masked: true, groupId: activeGroupId, ownerId: row.member_id,
    };
  });
}

export function mapMemberColors(rows: MemberColorRow[] | null): Record<string, string> {
  return Object.fromEntries((rows ?? []).map((row) => [row.user_id, row.color]));
}
