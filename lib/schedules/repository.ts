import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { CategoryRow, UserEventRow } from "./mappers";

export type DbResult<T> = { data: T | null; error: PostgrestError | null };

export type CategorySeed = {
  owner_id: string;
  name: string;
  color: string;
  is_default: boolean;
};

export type UserEventUpdate = {
  category_id: string;
  title: string;
  start_at: string;
  end_at: string;
};

export type NewUserEvent = {
  owner_id: string;
  category_id: string | null;
  title: string;
  start_at: string;
  end_at: string;
  is_group_public: boolean;
};

export type ConflictReplacement = {
  id: string;
  ownerId: string;
  expectedStartAt: string;
  expectedEndAt: string;
  title: string;
  categoryId: string | null;
  startAt: string;
  endAt: string;
};

type IdRow = { id: string };
type SavedCategory = { id: string; name: string; color: string };

export async function loadCategories(
  supabase: SupabaseClient,
  userId: string,
  defaults: CategorySeed[],
): Promise<DbResult<CategoryRow[]>> {
  let { data, error } = await supabase
    .from("categories").select("id, name, color, is_default").eq("owner_id", userId).order("created_at");
  if (!error && (!data || data.length === 0)) {
    const seeded = await supabase.from("categories").insert(defaults).select("id, name, color, is_default");
    data = seeded.data;
    error = seeded.error;
    // 同時載入兩次時，另一次可能已經建立好預設類別
    if (seeded.error?.code === "23505") {
      const again = await supabase.from("categories").select("id, name, color, is_default").eq("owner_id", userId).order("created_at");
      data = again.data;
      error = again.error;
    }
  }
  return { data: data as CategoryRow[] | null, error };
}

export async function loadUserEvents(
  supabase: SupabaseClient,
  userId: string,
): Promise<DbResult<UserEventRow[]>> {
  const { data, error } = await supabase
    .from("events").select("id, title, category_id, start_at, end_at").eq("owner_id", userId).order("start_at");
  return { data: data as UserEventRow[] | null, error };
}

export async function deleteUserEvent(
  supabase: SupabaseClient,
  eventId: string,
): Promise<DbResult<IdRow[]>> {
  const { data, error } = await supabase.from("events").delete().eq("id", eventId).select("id");
  return { data: data as IdRow[] | null, error };
}

export async function moveEventsToCategory(
  supabase: SupabaseClient,
  categoryId: string,
  fallbackCategoryId: string,
): Promise<DbResult<null>> {
  const { data, error } = await supabase.from("events").update({ category_id: fallbackCategoryId }).eq("category_id", categoryId);
  return { data: data as null, error };
}

export async function deleteCategoryById(
  supabase: SupabaseClient,
  categoryId: string,
): Promise<DbResult<IdRow[]>> {
  const { data, error } = await supabase.from("categories").delete().eq("id", categoryId).select("id");
  return { data: data as IdRow[] | null, error };
}

export async function updateUserEvent(
  supabase: SupabaseClient,
  eventId: string,
  values: UserEventUpdate,
): Promise<DbResult<IdRow[]>> {
  const { data, error } = await supabase.from("events").update(values).eq("id", eventId).select("id");
  return { data: data as IdRow[] | null, error };
}

export async function insertUserEvent(
  supabase: SupabaseClient,
  values: NewUserEvent,
): Promise<DbResult<IdRow>> {
  const { data, error } = await supabase.from("events").insert(values).select("id").single();
  return { data: data as IdRow | null, error };
}

export async function updateCategory(
  supabase: SupabaseClient,
  categoryId: string,
  name: string,
  color: string,
): Promise<DbResult<IdRow[]>> {
  const { data, error } = await supabase.from("categories")
    .update({ name, color }).eq("id", categoryId).select("id");
  return { data: data as IdRow[] | null, error };
}

export async function insertCategory(
  supabase: SupabaseClient,
  ownerId: string,
  name: string,
  color: string,
): Promise<DbResult<SavedCategory>> {
  const { data, error } = await supabase.from("categories").insert({
    owner_id: ownerId, name, color, is_default: false,
  }).select("id, name, color").single();
  return { data: data as SavedCategory | null, error };
}

export async function replaceConflictingUserEvent(
  supabase: SupabaseClient,
  replacement: ConflictReplacement,
): Promise<DbResult<IdRow[]>> {
  const { data, error } = await supabase
    .from("events")
    .update({
      title: replacement.title,
      category_id: replacement.categoryId,
      start_at: replacement.startAt,
      end_at: replacement.endAt,
      is_group_public: false,
    })
    .eq("id", replacement.id)
    .eq("owner_id", replacement.ownerId)
    .eq("start_at", replacement.expectedStartAt)
    .eq("end_at", replacement.expectedEndAt)
    .select("id");
  return { data: data as IdRow[] | null, error };
}

export async function updateUserEventTimes(
  supabase: SupabaseClient,
  eventId: string,
  startAt: string,
  endAt: string,
): Promise<DbResult<IdRow[]>> {
  const { data, error } = await supabase.from("events")
    .update({ start_at: startAt, end_at: endAt })
    .eq("id", eventId)
    .select("id");
  return { data: data as IdRow[] | null, error };
}

export async function insertUserEvents(
  supabase: SupabaseClient,
  rows: NewUserEvent[],
): Promise<DbResult<IdRow[]>> {
  const { data, error } = await supabase.from("events").insert(rows).select("id");
  return { data: data as IdRow[] | null, error };
}

export async function deleteUserEvents(
  supabase: SupabaseClient,
  ids: string[],
): Promise<DbResult<IdRow[]>> {
  const { data, error } = await supabase.from("events").delete().in("id", ids).select("id");
  return { data: data as IdRow[] | null, error };
}
