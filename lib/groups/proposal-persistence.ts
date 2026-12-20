import type { SupabaseClient } from "@supabase/supabase-js";
import { insertGroupEvents, type GroupDbResult } from "./repository";
import type { Proposal } from "../schedules/types";
import { formatTime } from "../schedules/time";

export async function persistGroupProposal(
  supabase: SupabaseClient,
  input: { proposal: Proposal[] },
): Promise<GroupDbResult<{ id: string }[]>> {
  const rows = input.proposal.map((item) => ({
    group_id: item.groupId,
    title: item.title,
    start_at: new Date(`${item.date}T${formatTime(item.start)}:00`).toISOString(),
    end_at: new Date(`${item.date}T${formatTime(item.end)}:00`).toISOString(),
  }));
  return insertGroupEvents(supabase, rows);
}
