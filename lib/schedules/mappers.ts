import { getDateKey } from "@/lib/calendar";
import type { Category, ScheduleItem } from "./types";

export type CategoryRow = {
  id: string;
  name: string;
  color: string;
  is_default: boolean;
};

export type UserEventRow = {
  id: string;
  title: string;
  category_id: string;
  start_at: string;
  end_at: string;
};

export function mapCategories(rows: CategoryRow[] | null, initialCategories: Category[]): Category[] {
  return (rows ?? []).map((row) => {
    const defaultCategory = row.is_default
      ? initialCategories.find((category) => category.name === row.name)
      : undefined;
    const color = defaultCategory?.color ?? row.color;
    return {
      id: row.id,
      name: row.name,
      color,
      softColor: defaultCategory?.softColor ?? `${color}1c`,
    };
  });
}

export function mapUserEvents(
  rows: UserEventRow[] | null,
  categoryRows: CategoryRow[] | null,
): ScheduleItem[] {
  const categoryNames = new Map((categoryRows ?? []).map((row) => [row.id, row.name]));
  return (rows ?? []).map((row) => {
    const startDate = new Date(row.start_at);
    const endDate = new Date(row.end_at);
    return {
      id: row.id,
      title: row.title,
      category: categoryNames.get(row.category_id) ?? "學習",
      date: getDateKey(startDate),
      start: startDate.getHours() + startDate.getMinutes() / 60,
      end: startDate.getHours() + startDate.getMinutes() / 60 + (endDate.getTime() - startDate.getTime()) / 3_600_000,
    };
  });
}
