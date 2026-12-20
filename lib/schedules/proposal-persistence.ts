import type { SupabaseClient } from "@supabase/supabase-js";
import { insertUserEvents, type DbResult, type NewUserEvent } from "./repository";
import { formatTime } from "./time";
import type { Category, Proposal } from "./types";

export async function persistPersonalProposal(
  supabase: SupabaseClient,
  input: { proposal: Proposal[]; categories: Category[]; userId: string },
): Promise<DbResult<{ id: string }[]>> {
  const rows: NewUserEvent[] = input.proposal.map((item) => {
    const category = input.categories.find((entry) => entry.name === item.category) ?? input.categories[0];
    return {
      owner_id: input.userId,
      category_id: category?.id ?? null,
      title: item.title,
      start_at: new Date(`${item.date}T${formatTime(item.start)}:00`).toISOString(),
      end_at: new Date(`${item.date}T${formatTime(item.end)}:00`).toISOString(),
      is_group_public: false,
    };
  });
  return insertUserEvents(supabase, rows);
}
