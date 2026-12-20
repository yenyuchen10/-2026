import { getDateKey, parseDateKey } from "../calendar";

const CHINESE_DIGITS: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

const WEEKDAY_CHARS = "一二三四五六日天";

export type RelativeDayPhrase = {
  phrase: string;
  index: number;
  offset: number;
  label: string;
};

export type WeekdayPhrase = {
  phrase: string;
  index: number;
  prefix: string;
  weekOffset: number;
  weekdayIndex: number;
};

export type WeekPhrase = {
  phrase: string;
  index: number;
  prefix: string;
  weekOffset: number;
};

export type WeekendPhrase = WeekPhrase;

export function parseNumberText(value: string): number {
  if (/^\d+(?:\.\d+)?$/.test(value)) return Number(value);
  if (value in CHINESE_DIGITS) return CHINESE_DIGITS[value];
  if (value.startsWith("十")) {
    return 10 + (CHINESE_DIGITS[value.slice(1)] ?? 0);
  }
  if (value.includes("十")) {
    const [tens, ones] = value.split("十");
    return (tens ? CHINESE_DIGITS[tens] ?? 1 : 1) * 10
      + (ones ? CHINESE_DIGITS[ones] ?? 0 : 0);
  }
  return Number.NaN;
}

export function matchRelativeDayPhrase(
  text: string,
  preferFarthest = false,
): RelativeDayPhrase | undefined {
  const pattern = /大後天|後天|明天|明早|明晚|今天|今日|今晚/g;
  const matches: Array<{ phrase: string; index: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    matches.push({ phrase: match[0], index: match.index });
  }
  const selected = preferFarthest
    ? matches.sort((left, right) => (
      relativeDayPriority(right.phrase) - relativeDayPriority(left.phrase)
      || left.index - right.index
    ))[0]
    : matches[0];
  if (!selected) return undefined;

  const phrase = selected.phrase;
  const offset = phrase === "大後天" ? 3 : phrase === "後天" ? 2 : phrase.startsWith("明") ? 1 : 0;
  return {
    phrase,
    index: selected.index,
    offset,
    label: offset === 3 ? "大後天" : offset === 2 ? "後天" : offset === 1 ? "明天" : "今天",
  };
}

function relativeDayPriority(phrase: string): number {
  if (phrase === "大後天") return 3;
  if (phrase === "後天") return 2;
  return phrase.startsWith("明") ? 1 : 0;
}

export function matchWeekdayPhrase(text: string): WeekdayPhrase | undefined {
  const match = text.match(new RegExp(`(下下|下個|下|這個|這|本)?(?:週|周|星期|禮拜)([${WEEKDAY_CHARS}])(?!末)`));
  if (!match) return undefined;

  const prefix = match[1] ?? "";
  return {
    phrase: match[0],
    index: match.index ?? 0,
    prefix,
    weekOffset: prefix === "下下" ? 2 : prefix.startsWith("下") ? 1 : 0,
    weekdayIndex: Math.min(WEEKDAY_CHARS.indexOf(match[2]), 6),
  };
}

export function matchWeekendPhrase(text: string): WeekendPhrase | undefined {
  const match = text.match(/(下下|下個|下|這個|這|本)?(週末|周末)/);
  if (!match) return undefined;

  const prefix = match[1] ?? "";
  return {
    phrase: match[0],
    index: match.index ?? 0,
    prefix,
    weekOffset: prefix === "下下" ? 2 : prefix.startsWith("下") ? 1 : 0,
  };
}

export function matchWeekPhrase(text: string, weekOffsetFilter?: number): WeekPhrase | undefined {
  const pattern = /(下下|下個|下|這個|這|本)(?:週|周|星期|禮拜)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const prefix = match[1];
    const weekOffset = prefix === "下下" ? 2 : prefix.startsWith("下") ? 1 : 0;
    if (weekOffsetFilter === undefined || weekOffset === weekOffsetFilter) {
      return {
        phrase: match[0],
        index: match.index,
        prefix,
        weekOffset,
      };
    }
  }
  return undefined;
}

export function addCalendarDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function getMondayOfWeek(date: Date, weekOffset = 0): Date {
  const monday = parseDateKey(getDateKey(date));
  const offsetToMonday = monday.getDay() === 0 ? -6 : 1 - monday.getDay();
  monday.setDate(monday.getDate() + offsetToMonday + weekOffset * 7);
  return monday;
}

export function getWeekDates(monday: Date, weekOffset = 0): Date[] {
  return Array.from({ length: 7 }, (_, index) =>
    addCalendarDays(monday, weekOffset * 7 + index));
}

export function getWeekendDates(monday: Date, weekOffset = 0): Date[] {
  return [5, 6].map((index) => addCalendarDays(monday, weekOffset * 7 + index));
}
