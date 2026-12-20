import { PostgrestError, type SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { rescheduleAndSaveUserEvents } from "../../lib/schedules/repository";
import type { Proposal, RescheduleMove } from "../../lib/schedules/types";

type QueryResult = {
  data: { id: string }[] | null;
  error: PostgrestError | null;
};

function createSupabase(results: QueryResult[]) {
  const updatedValues: unknown[] = [];
  const filteredIds: string[] = [];
  let insertedValues: unknown;
  const query = {
    update(values: unknown) {
      updatedValues.push(values);
      return query;
    },
    insert(values: unknown) {
      insertedValues = values;
      return query;
    },
    eq(_column: string, value: string) {
      filteredIds.push(value);
      return query;
    },
    select() {
      return Promise.resolve(results.shift() ?? { data: null, error: null });
    },
  };
  return {
    client: { from: () => query } as unknown as SupabaseClient,
    updatedValues,
    filteredIds,
    getInsertedValues: () => insertedValues,
  };
}

const successfulResult = (id: string): QueryResult => ({ data: [{ id }], error: null });

const failedResult = (): QueryResult => ({
  data: null,
  error: new PostgrestError({
    code: "42501",
    details: "",
    hint: "",
    message: "permission denied",
  }),
});

const movement = (id: string): RescheduleMove => ({
  item: {
    id,
    title: `Event ${id}`,
    category: "Study",
    date: "2026-12-21",
    start: 10,
    end: 11,
  },
  date: "2026-12-21",
  start: 11,
  end: 12,
});

const proposal: Proposal[] = [{
  title: "Study",
  category: "Study",
  date: "2026-12-22",
  start: 10,
  end: 11,
}];

describe("reschedule persistence", () => {
  it("stops on the first update failure and rolls back completed updates in reverse order", async () => {
    const fake = createSupabase([
      successfulResult("first"),
      successfulResult("second"),
      failedResult(),
      successfulResult("second"),
      successfulResult("first"),
    ]);

    const result = await rescheduleAndSaveUserEvents(fake.client, {
      movements: [movement("first"), movement("second"), movement("third")],
      proposal,
      categories: [],
      userId: "user-1",
    });

    expect(result).toEqual({ kind: "update-failed", error: failedResult().error, rollbackFailed: false });
    expect(fake.filteredIds).toEqual(["first", "second", "third", "second", "first"]);
    expect(fake.updatedValues).toHaveLength(5);
  });

  it("rolls back all moved events in reverse order when proposal insertion fails", async () => {
    const fake = createSupabase([
      successfulResult("first"),
      successfulResult("second"),
      failedResult(),
      successfulResult("second"),
      successfulResult("first"),
    ]);

    const result = await rescheduleAndSaveUserEvents(fake.client, {
      movements: [movement("first"), movement("second")],
      proposal,
      categories: [],
      userId: "user-1",
    });

    expect(result).toEqual({ kind: "insert-failed", error: failedResult().error, rollbackFailed: false });
    expect(fake.filteredIds).toEqual(["first", "second", "second", "first"]);
    expect(fake.getInsertedValues()).toEqual([{
      owner_id: "user-1",
      category_id: null,
      title: "Study",
      start_at: new Date("2026-12-22T10:00:00").toISOString(),
      end_at: new Date("2026-12-22T11:00:00").toISOString(),
      is_group_public: false,
    }]);
  });
});
