import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type {
  GroupBusyRow,
  GroupEventRow,
  GroupMembershipRow,
  MemberColorRow,
} from "./mappers";

export type GroupDbResult<T> = { data: T | null; error: PostgrestError | null };

export type GroupEventInsert = {
  group_id: string | undefined;
  title: string;
  start_at: string;
  end_at: string;
};

type IdRow = { id: string };
type GroupRow = { id: string; name: string };

export async function joinGroupByInvite(
  supabase: SupabaseClient,
  inviteCode: string,
): Promise<GroupDbResult<string>> {
  const { data, error } = await supabase.rpc("join_group_by_invite", { invite_code: inviteCode });
  return { data: data as string | null, error };
}

export async function loadMyGroups(supabase: SupabaseClient): Promise<GroupDbResult<GroupMembershipRow[]>> {
  const { data, error } = await supabase.rpc("get_my_groups");
  return { data: data as GroupMembershipRow[] | null, error };
}

export async function loadGroupEvents(supabase: SupabaseClient): Promise<GroupDbResult<GroupEventRow[]>> {
  const { data, error } = await supabase
    .from("app_group_events").select("id, group_id, title, start_at, end_at").order("start_at");
  return { data: data as GroupEventRow[] | null, error };
}

export async function loadGroupBusy(
  supabase: SupabaseClient,
  groupId: string,
): Promise<GroupDbResult<GroupBusyRow[]>> {
  const { data, error } = await supabase.rpc("app_group_busy", { target_group: groupId });
  return { data: data as GroupBusyRow[] | null, error };
}

export async function loadMemberColors(
  supabase: SupabaseClient,
  groupId: string,
): Promise<GroupDbResult<MemberColorRow[]>> {
  const { data, error } = await supabase.from("app_member_colors")
    .select("user_id, color").eq("group_id", groupId);
  return { data: data as MemberColorRow[] | null, error };
}

export async function loadMyGroupBusySharing(
  supabase: SupabaseClient,
  groupId: string,
): Promise<GroupDbResult<boolean>> {
  const { data, error } = await supabase.rpc("get_my_group_busy_sharing", { target_group: groupId });
  return { data: data as boolean | null, error };
}

export async function insertGroup(
  supabase: SupabaseClient,
  name: string,
  ownerId: string,
): Promise<GroupDbResult<GroupRow>> {
  const { data, error } = await supabase.from("groups").insert({
    name, owner_id: ownerId,
  }).select("id, name").single();
  return { data: data as GroupRow | null, error };
}

export async function insertGroupOwnerMembership(
  supabase: SupabaseClient,
  groupId: string,
  userId: string,
): Promise<GroupDbResult<null>> {
  const { data, error } = await supabase.from("group_members").insert({
    group_id: groupId, user_id: userId, role: "owner",
  });
  return { data: data as null, error };
}

export async function renameGroup(
  supabase: SupabaseClient,
  groupId: string,
  name: string,
): Promise<GroupDbResult<GroupRow[]>> {
  const { data, error } = await supabase
    .from("groups")
    .update({ name })
    .eq("id", groupId)
    .select("id, name");
  return { data: data as GroupRow[] | null, error };
}

export async function upsertGroupMemberColor(
  supabase: SupabaseClient,
  groupId: string,
  userId: string,
  color: string,
): Promise<GroupDbResult<null>> {
  const { data, error } = await supabase.from("app_member_colors")
    .upsert({ group_id: groupId, user_id: userId, color }, { onConflict: "group_id,user_id" });
  return { data: data as null, error };
}

export async function setGroupBusySharing(
  supabase: SupabaseClient,
  groupId: string,
  enabled: boolean,
): Promise<GroupDbResult<boolean>> {
  const { data, error } = await supabase.rpc("set_my_group_busy_sharing", {
    target_group: groupId,
    enabled,
  });
  return { data: data as boolean | null, error };
}

export async function getGroupInvite(
  supabase: SupabaseClient,
  groupId: string,
): Promise<GroupDbResult<string>> {
  const { data, error } = await supabase.rpc("get_group_invite", { target_group: groupId });
  return { data: data as string | null, error };
}

export async function insertGroupEvent(
  supabase: SupabaseClient,
  values: GroupEventInsert,
): Promise<GroupDbResult<IdRow>> {
  const { data, error } = await supabase.from("app_group_events").insert(values).select("id").single();
  return { data: data as IdRow | null, error };
}

export async function insertGroupEvents(
  supabase: SupabaseClient,
  rows: GroupEventInsert[],
): Promise<GroupDbResult<IdRow[]>> {
  const { data, error } = await supabase.from("app_group_events").insert(rows).select("id");
  return { data: data as IdRow[] | null, error };
}

export async function deleteGroupEvent(
  supabase: SupabaseClient,
  eventId: string,
): Promise<GroupDbResult<IdRow[]>> {
  const { data, error } = await supabase.from("app_group_events").delete().eq("id", eventId).select("id");
  return { data: data as IdRow[] | null, error };
}

export async function deleteGroupEvents(
  supabase: SupabaseClient,
  eventIds: string[],
): Promise<GroupDbResult<IdRow[]>> {
  const { data, error } = await supabase.from("app_group_events").delete().in("id", eventIds).select("id");
  return { data: data as IdRow[] | null, error };
}
