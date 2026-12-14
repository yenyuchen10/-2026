// AI 管家的排程解析（規則式，不需要 API 金鑰）
import { createScheduleProposals, resolveSchedulingCategory, type SchedulingProposal } from "./ai-scheduling";
import { getCalendarDates, getDateKey, parseDateKey } from "./calendar";
import type { TimeRange } from "./schedules";

const NUM = "(?:\\d+(?:\\.\\d+)?|[一二兩三四五六七八九十]+)";
const COUNT = "(?:\\d+|[一二兩三四五六七八九十]+)";
const WEEKDAYS = "一二三四五六日天";

type When = { dates?: string[]; deadline?: string; period?: string; repeatDaily?: boolean };

function toNumber(value: string) {
  if (/^\d/.test(value)) return Number(value);
  const digit = (c: string) => (c === "兩" ? 2 : "一二三四五六七八九".indexOf(c) + 1);
  if (!value.includes("十")) return digit(value);
  const [tens, ones] = value.split("十");
  return (tens ? digit(tens) : 1) * 10 + (ones ? digit(ones) : 0);
}

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function extractDate(input: string, now: Date): { rest: string; when: When; error?: string } {
  let rest = input;
  const when: When = {};
  const today = parseDateKey(getDateKey(now));
  const monday = getCalendarDates(today, "week")[0];
  const take = (pattern: RegExp) => {
    const match = rest.match(pattern);
    if (match) rest = rest.replace(match[0], " ");
    return match;
  };
  let match: RegExpMatchArray | null;

  if ((match = take(/(\d{4})\s*(?:[-/年])\s*(\d{1,2})\s*(?:[-/月])\s*(\d{1,2})\s*日?/))) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day, 12);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
      return { rest, when, error: `沒有 ${match[1]}/${month}/${day} 這個日期。` };
    }
    when.dates = [getDateKey(date)];
  } else if ((match = take(/(\d{1,2})\s*(?:月|\/)\s*(\d{1,2})\s*[日號]?/))) {
    const month = Number(match[1]);
    const day = Number(match[2]);
    let date = new Date(today.getFullYear(), month - 1, day, 12);
    // 超過半年以前的日期視為明年
    if (today.getTime() - date.getTime() > 180 * 86_400_000) date = new Date(today.getFullYear() + 1, month - 1, day, 12);
    if (date.getMonth() !== month - 1) return { rest, when, error: `沒有 ${month}/${day} 這個日期。` };
    when.dates = [getDateKey(date)];
  } else if ((match = take(new RegExp(`(${COUNT})\\s*(週|周|星期|天|日)\\s*(?:之內|以內|內|内)`)))) {
    const amount = toNumber(match[1] ?? "");
    const unit = match[2] ?? "";
    const days = amount * (unit === "週" || unit === "周" || unit === "星期" ? 7 : 1);
    if (days > 0) when.deadline = getDateKey(addDays(today, days));
  } else if ((match = take(/大後天|後天|明天|明早|明晚|今天|今日|今晚/))) {
    const word = match[0];
    const offset = word === "大後天" ? 3 : word === "後天" ? 2 : word.startsWith("明") ? 1 : 0;
    when.dates = [getDateKey(addDays(today, offset))];
    if (word.endsWith("晚")) when.period = "晚上";
    if (word.endsWith("早")) when.period = "早上";
  } else if ((match = take(new RegExp(`(下下|下個|下|這個|這|本)?(?:週|周|星期|禮拜)([${WEEKDAYS}])(?!末)`)))) {
    const prefix = match[1] ?? "";
    const index = Math.min(WEEKDAYS.indexOf(match[2]), 6);
    const weeks = prefix === "下下" ? 2 : prefix.startsWith("下") ? 1 : 0;
    let date = addDays(monday, weeks * 7 + index);
    // 只說「週三」且本週已過，就排下一個週三
    if (!prefix && getDateKey(date) < getDateKey(today)) date = addDays(date, 7);
    when.dates = [getDateKey(date)];
  } else if ((match = take(/(下下|下個|下|這個|這|本)?(週末|周末)/))) {
    const weeks = match[1] === "下下" ? 2 : match[1]?.startsWith("下") ? 1 : 0;
    when.dates = [5, 6].map((index) => getDateKey(addDays(monday, weeks * 7 + index)));
  } else if ((match = take(/(下下|下個|下|這個|這|本)(?:週|周|星期|禮拜)/))) {
    const weeks = match[1] === "下下" ? 2 : match[1].startsWith("下") ? 1 : 0;
    when.dates = Array.from({ length: 7 }, (_, index) => getDateKey(addDays(monday, weeks * 7 + index)));
  }

  const repeatMatch = rest.match(new RegExp(
    `(?:(?:連續|連著|接下來|未來)\\s*)?(${COUNT})\\s*天(?!後|前|之後|以後|以前|之前|內|内|之內|以內)`,
  ));
  if (repeatMatch) {
    const days = toNumber(repeatMatch[1] ?? "");
    if (days > 0) {
      const start = when.dates?.[0] ? parseDateKey(when.dates[0]) : today;
      when.deadline = getDateKey(addDays(start, days));
      when.dates = undefined;
      when.repeatDaily = true;
      rest = rest.replace(repeatMatch[0], " ").replace(/^\s*(?:起|開始)/, " ");
    }
  }

  if (when.dates) {
    rest = rest.replace(new RegExp(`(?:下下|下個|下|這個|這|本)?(?:週|周|星期|禮拜)[${WEEKDAYS}](?!末)`, "g"), " ");
  }

  if (when.dates && /^\s*(之前|以前|前)/.test(rest.slice(match?.index ?? 0))) {
    rest = rest.replace(/之前|以前|前/, " ");
    when.deadline = when.dates[0];
    when.dates = undefined;
  }
  return { rest, when };
}

function periodWindow(period: string | undefined): TimeRange | undefined {
  if (!period) return undefined;
  if (period === "凌晨") return { start: 0, end: 6 };
  if (period === "清晨" || period === "早上" || period === "上午") return { start: 6, end: 12 };
  if (period === "中午") return { start: 11, end: 14 };
  if (period === "下午") return { start: 12, end: 18 };
  if (period === "傍晚") return { start: 17, end: 20 };
  return { start: 18, end: 24 };
}

function toHour(raw: string, minutes: string | undefined, half: boolean, period: string | undefined) {
  let hour = toNumber(raw);
  if (period === "下午" || period === "傍晚" || period === "晚上" || period === "晚間") {
    if (hour < 12) hour += 12;
    else if (hour === 12 && period !== "下午") hour = 24;
  } else if (period === "中午") {
    if (hour < 5) hour += 12;
  } else if (!period && hour >= 1 && hour <= 5) {
    hour += 12;
  }
  return hour + (half ? 0.5 : Number(minutes ?? 0) / 60);
}

function parseSegment(segment: string, now: Date, inherited: When) {
  const dated = extractDate(segment, now);
  let rest = dated.rest;
  const when: When = { ...dated.when };
  const repeatDaily = /每天|每日|天天/.test(rest);
  if (repeatDaily) rest = rest.replace(/每天|每日|天天/g, " ");
  when.repeatDaily = repeatDaily || when.repeatDaily || inherited.repeatDaily;

  const periodMatch = rest.match(/凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|晚間/);
  if (periodMatch) {
    when.period = periodMatch[0];
    rest = rest.replace(periodMatch[0], " ");
  }
  const period = when.period ?? inherited.period;

  let duration: number | undefined;
  const hourMatch = rest.match(new RegExp(`(?:(半)|(${NUM})\\s*個?(半)?)\\s*(?:小時|鐘頭)(半)?(?:鐘)?`));
  if (hourMatch) {
    duration = hourMatch[1] ? 0.5 : toNumber(hourMatch[2]) + (hourMatch[3] || hourMatch[4] ? 0.5 : 0);
    rest = rest.replace(hourMatch[0], " ");
  }
  const minuteMatch = rest.match(new RegExp(`(${NUM})\\s*分鐘`));
  if (minuteMatch) {
    duration = (duration ?? 0) + toNumber(minuteMatch[1]) / 60;
    rest = rest.replace(minuteMatch[0], " ");
  }

  const countCandidate = rest.match(new RegExp(`(${COUNT})\\s*(課|章|單元|節|篇)`));
  const countMatch = countCandidate
    && !rest.slice(0, countCandidate.index).trimEnd().endsWith("第")
    ? countCandidate
    : null;
  const itemCount = countMatch ? toNumber(countMatch[1]) : undefined;
  const itemUnit = countMatch?.[2];
  if (countMatch) rest = rest.replace(countMatch[0], " ");

  const clock = `(${NUM})\\s*(?::(\\d{2})|點(?:(半)|(\\d{1,2})分?)?)`;
  const rangeMatch = rest.match(new RegExp(`(\\d{1,2}|[一二兩三四五六七八九十]+)\\s*(?::(\\d{2})|點(半)?)?\\s*(?:到|至|-|–|—|~|～)\\s*${clock}`));
  const timeMatch = rangeMatch ? null : rest.match(new RegExp(`${clock}\\s*(之後|以後|後|起|之前|以前|前)?`));
  let start: number | undefined;
  let windowBound: TimeRange | undefined;
  if (rangeMatch) {
    const rangeStart = toHour(rangeMatch[1], rangeMatch[2], Boolean(rangeMatch[3]), period);
    let rangeEnd = toHour(rangeMatch[4], rangeMatch[5] ?? rangeMatch[7], Boolean(rangeMatch[6]), period);
    if (rangeEnd <= rangeStart && rangeEnd + 12 > rangeStart) rangeEnd += 12;
    if (duration !== undefined || rangeEnd - rangeStart > 4) {
      windowBound = { start: rangeStart, end: rangeEnd };
    } else {
      start = rangeStart;
      duration = rangeEnd - rangeStart;
    }
    rest = rest.replace(rangeMatch[0], " ");
  } else if (timeMatch && !(timeMatch[0].trim() === "一點" && !period)) {
    const hour = toHour(timeMatch[1], timeMatch[2] ?? timeMatch[4], Boolean(timeMatch[3]), period);
    const modifier = timeMatch[5];
    if (modifier === "之後" || modifier === "以後" || modifier === "後" || modifier === "起") {
      windowBound = { start: hour, end: 24 };
    } else if (modifier === "之前" || modifier === "以前" || modifier === "前") {
      windowBound = { start: 6, end: hour };
    } else {
      start = hour;
    }
    rest = rest.replace(timeMatch[0], " ");
  }

  const filler = "接下來|原先|原本|原行程|固定|一定要|必須|硬要|就要|無論如何|不可更動|不可調整|請|麻煩|可以|能不能|能|幫我們|幫我|幫忙|幫|替我|我想要|我想|我要|我|想要|需要|安排|排程|排入|排(?!球|練|舞)|排掉|預留|新增|加入|找一個|找個|找一段|找|給|時間|時段|其他時間段|其他時間|其他時段|改到|移到|挪到|行事曆|行程|把|一下|一段|一個|在|的|去|要|有";
  let title = rest
    .replace(/\s+/g, " ")
    .replace(new RegExp(`^(?:${filler}|\\s|[。.!?:])+`), "")
    .replace(new RegExp(`(?:幫我們安排|幫我們排|幫我安排|幫我排|幫我|安排|排程|排入|時間|時段|行程|的|吧|嗎|喔|一下|\\s|[。.!?:])+$`), "")
    .trim();
  if (itemCount) {
    title = title
      .replace(/^(?:讀|念|唸|看|複習|預習)\s*/u, "")
      .replace(/(?:讀|看|念|唸)?完\s*$/u, "")
      .replace(/(?:幫我)?(?:安排|排程|排入|排)時間\s*$/u, "")
      .trim();
  }

  const hasSignal = duration !== undefined || start !== undefined || windowBound !== undefined
    || Boolean(when.dates || when.deadline || when.period || when.repeatDaily)
    || /安排|排|預留|新增/.test(segment);
  return {
    title,
    duration,
    start,
    windowBound,
    itemCount,
    itemUnit,
    when,
    fixed: /固定|一定要|必須|硬要|就要|無論如何|不可更動|不可調整/.test(segment),
    hasSignal,
    error: dated.error,
  };
}

export const PERIOD_GUIDE = "上午 06:00–12:00、中午 11:00–14:00、下午 12:00–18:00、傍晚 17:00–20:00、晚上 18:00–24:00";

function categoryOf(title: string, names: string[]) {
  // 句子裡直接提到使用者自訂的類別名稱時，以它為準
  const named = names.find((name) => title.includes(name));
  if (named) return named;
  if (/唱歌|吃飯|用餐|早餐|午餐|晚餐|宵夜|聚餐|聚會|出去玩|出遊|玩|打電動|遊戲|休息|娛樂|電影|逛街|運動|打球|追劇|練舞|跳舞|舞蹈/.test(title)) {
    return "娛樂";
  }
  return resolveSchedulingCategory(title);
}

export type ButlerResult =
  | { success: true; proposals: SchedulingProposal[]; usedDefaultDuration: boolean }
  | { success: false; reply: string };

function clockText(hour: number) {
  const minutes = Math.round(hour * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

const EXAMPLE = "例如「下週三下午排 2 小時複習微積分」或「明天 3 點到 5 點寫報告」。";

export function planFromMessage(
  input: string,
  options: {
    viewDateKeys: string[];
    busyFor: (dateKey: string) => TimeRange[][];
    fixedBusyFor?: (dateKey: string) => TimeRange[][];
    defaultTitle?: string;
    categoryNames?: string[];
    now?: Date;
  },
): ButlerResult {
  const now = options.now ?? new Date();
  // 往後進位到半點，避免使用者按「確認」時提案已經變成過去時間
  const earliest = new Date(now);
  earliest.setMinutes(Math.ceil((now.getMinutes() + 5) / 30) * 30, 0, 0);
  const todayKey = getDateKey(now);
  let segments = input.normalize("NFKC").split(/[,、;。\n]+|以及|然後|並且|還有/).filter((s) => s.trim());

  const firstContext = segments[0] ? parseSegment(segments[0], now, {}).when : {};
  const independentlyTimed = segments.length > 1 && segments.every((segment) => {
    const parsed = parseSegment(segment, now, {});
    return Boolean(parsed.title)
      && Boolean(parsed.when.dates || parsed.when.deadline || parsed.duration !== undefined
        || parsed.start !== undefined || parsed.windowBound || parsed.when.period);
  });
  if (independentlyTimed) {
    const parsedPriority = (segment: string) => {
      const parsed = parseSegment(segment, now, {});
      const defaultDeadline = getDateKey(addDays(parseDateKey(getDateKey(now)), 14));
      const deadline = parsed.when.deadline ?? parsed.when.dates?.[0]
        ?? firstContext.deadline ?? firstContext.dates?.[0] ?? defaultDeadline;
      const category = categoryOf(parsed.title, options.categoryNames ?? []);
      return {
        fixed: parsed.fixed,
        deadline,
        category: category === "學習" ? 3 : category === "工作" ? 2 : 1,
      };
    };
    segments = [...segments].sort((left, right) => {
      const leftPriority = parsedPriority(left);
      const rightPriority = parsedPriority(right);
      return Number(rightPriority.fixed) - Number(leftPriority.fixed)
        || leftPriority.deadline.localeCompare(rightPriority.deadline)
        || rightPriority.category - leftPriority.category;
    });
  }

  let inherited: When = independentlyTimed ? firstContext : {};
  const proposals: SchedulingProposal[] = [];
  const extraBusy = new Map<string, TimeRange[]>();
  let pendingSchedule: { duration?: number; start?: number; windowBound?: TimeRange } | null = null;
  let usedDefaultDuration = false;
  let sawSignal = false;

  for (const segment of segments) {
    const parsed = parseSegment(segment, now, inherited);
    if (parsed.error) return { success: false, reply: parsed.error };
    sawSignal ||= parsed.hasSignal;
    const hasOwnDate = Boolean(parsed.when.dates || parsed.when.deadline);
    const when: When = {
      dates: hasOwnDate ? parsed.when.dates : inherited.dates,
      deadline: hasOwnDate ? parsed.when.deadline : inherited.deadline,
      period: parsed.when.period ?? (parsed.start === undefined ? inherited.period : undefined),
      repeatDaily: parsed.when.repeatDaily ?? inherited.repeatDaily,
    };
    // 「幫大家找有空的時間」這類句子沒有實際任務名稱，改用預設標題
    if (options.defaultTitle && /^(大家|全員|小組|共同|我們|有空|空閒|都|的|時間)+$/.test(parsed.title)) parsed.title = "";
    if (!parsed.title) {
      if (parsed.duration !== undefined || parsed.start !== undefined || parsed.windowBound) {
        pendingSchedule = {
          duration: parsed.duration,
          start: parsed.start,
          windowBound: parsed.windowBound,
        };
      }
      inherited = when;
      continue;
    }
    if (!parsed.hasSignal && !sawSignal) continue;
    inherited = { dates: when.dates, deadline: when.deadline, repeatDaily: when.repeatDaily };

    const start = parsed.start ?? pendingSchedule?.start;
    const windowBound = parsed.windowBound ?? pendingSchedule?.windowBound;
    const requestedDuration = parsed.duration ?? pendingSchedule?.duration;
    pendingSchedule = null;
    const duration = requestedDuration ?? 1;
    if (requestedDuration === undefined) usedDefaultDuration = true;
    if (parsed.itemCount !== undefined && (parsed.itemCount < 1 || parsed.itemCount > 30)) {
      return { success: false, reply: "一次最多安排 30 個章節或項目，請分批安排。" };
    }
    if (!(duration > 0 && duration <= 16)) return { success: false, reply: "時長需大於 0 且不超過 16 小時，請調整後再試。" };
    const periodWin = periodWindow(when.period);
    const fullWindow = start !== undefined
      ? { start, end: start + duration }
      : windowBound
        ? (periodWin
          ? { start: Math.max(windowBound.start, periodWin.start), end: Math.min(windowBound.end, periodWin.end) }
          : windowBound)
        : periodWin ?? { start: 6, end: 24 };
    if (fullWindow.start < 6) return { success: false, reply: "行事曆的時間是早上 06:00 到晚上 24:00，請換一個時段。" };
    if (fullWindow.end > 24) return { success: false, reply: "這個時段會超過晚上 12 點，請拆開安排。" };
    if (fullWindow.end - fullWindow.start < duration) {
      return { success: false, reply: `「${parsed.title}」指定的時段範圍（${clockText(fullWindow.start)}–${clockText(fullWindow.end)}）不足 ${Math.round(duration * 100) / 100} 小時，請調整時間。` };
    }

    let dateKeys = when.dates;
    if (!dateKeys) {
      const horizonDays = when.deadline
        ? Math.max(0, Math.ceil(
          (parseDateKey(when.deadline).getTime() - parseDateKey(todayKey).getTime()) / 86_400_000,
        ))
        : 14;
      dateKeys = Array.from({ length: Math.min(horizonDays, 365) }, (_, index) => (
        getDateKey(addDays(parseDateKey(todayKey), index))
      ));
      // 使用者正在看未來的某一週時，優先排在那一週
      const viewed = when.deadline
        ? []
        : options.viewDateKeys.filter((key) => key > todayKey);
      if (viewed.length === 7) dateKeys = viewed;
    }
    if (dateKeys.length === 0) {
      return {
        success: false,
        reply: `「${parsed.title}」的期限已到或期限內沒有可安排的日期，請提供未來的期限。`,
      };
    }
    if (dateKeys.every((key) => key < todayKey)) {
      return { success: false, reply: `「${parsed.title}」指定的日期已經過了，可以改說「下週…」。` };
    }
    const nowHour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    if (when.dates?.length === 1 && when.dates[0] === todayKey
      && ((start !== undefined && start < nowHour)
        || (windowBound !== undefined && windowBound.end <= nowHour))) {
      return { success: false, reply: `「${parsed.title}」指定的時間已經過了，不能安排在過去的時段，請改選未來時間。` };
    }

    // 沒指定確切時間時，先找 08:00 以後，找不到才用到清晨
    const windows = start === undefined && fullWindow.start === 6
      ? [{ start: 8, end: fullWindow.end }, fullWindow]
      : [fullWindow];
    const task = {
      title: parsed.title,
      category: categoryOf(parsed.title, options.categoryNames ?? []),
      durationHours: duration,
    };

    // 「下週每天」等重複指令必須逐日建立提案，不能只取整週第一個空檔。
    // 每天各自檢查忙碌時段，並把已選時段加入 extraBusy，避免同一天的其他任務重疊。
    const targetDates = when.repeatDaily && parsed.itemCount === undefined
      ? dateKeys.filter((key) => key > todayKey
        || (key === todayKey && (start === undefined || start >= earliest.getHours() + earliest.getMinutes() / 60)))
      : [undefined];
    if (when.repeatDaily && parsed.itemCount === undefined && targetDates.length === 0) {
      return { success: false, reply: `「${parsed.title}」指定的日期已經過了，可以改說「下週…」。` };
    }

    const segmentProposals: SchedulingProposal[] = [];
    const placements: Array<{ candidateDates: string[]; itemIndex: number | null }> =
      when.repeatDaily && parsed.itemCount === undefined
      ? targetDates
        .filter((date): date is string => date !== undefined)
        .map((date) => ({ candidateDates: [date], itemIndex: null }))
      : Array.from({ length: parsed.itemCount ?? 1 }, (_, itemIndex) => {
        const offset = itemIndex % dateKeys.length;
        return {
          candidateDates: [...dateKeys.slice(offset), ...dateKeys.slice(0, offset)],
          itemIndex: parsed.itemCount === undefined ? null : itemIndex,
        };
      });
    const repeatSeriesId = when.repeatDaily && parsed.itemCount === undefined
      ? `repeat-${proposals.length}`
      : undefined;
    for (const placement of placements) {
      const { candidateDates, itemIndex } = placement;
      const busy = Object.fromEntries(candidateDates.map((key) => {
        const members = parsed.fixed && options.fixedBusyFor
          ? options.fixedBusyFor(key)
          : options.busyFor(key);
        return [key, (members.length ? members : [[]]).map((ranges) => [...ranges, ...(extraBusy.get(key) ?? [])])];
      }));

      const itemTitle = itemIndex === null
        ? task.title
        : `${task.title || parsed.itemUnit || "項目"}（第 ${itemIndex + 1} ${parsed.itemUnit ?? "項"}）`;
      const itemTask = { ...task, title: itemTitle };
      let result: SchedulingProposal[] | null = null;
      for (const window of windows) {
        result = createScheduleProposals(
          [{ ...itemTask, window }],
          candidateDates,
          busy,
          earliest,
        );
        if (result) break;
      }

      if (!result) {
        const range = `${when.period ?? "可安排時段"}（${clockText(fullWindow.start)}–${clockText(fullWindow.end)}）`;
        const remainingDays = when.deadline
          ? Math.max(0, Math.round(
            (parseDateKey(when.deadline).getTime() - parseDateKey(todayKey).getTime()) / 86_400_000,
          ))
          : null;
        let alternativeHint = "";
        if (!when.repeatDaily && candidateDates.length === 1) {
          const singleDate = candidateDates[0];
          const alt = createScheduleProposals(
            [{ ...itemTask, window: { start: 6, end: 24 } }],
            [singleDate],
            busy,
            earliest,
          );
          if (alt && alt[0]) {
            alternativeHint = `（當天其他空檔例如 ${clockText(alt[0].start)}–${clockText(alt[0].end)}）`;
          }
        }
        return {
          success: false,
          reply: when.repeatDaily
            ? `「${parsed.title}」${remainingDays === null ? "" : `期限還剩 ${remainingDays} 天，但`}並非每天都有${range}的連續 ${Math.round(duration * 100) / 100} 小時空檔，期限內無法完成這項安排，請調整期限或時長。`
            : `「${itemTitle}」${remainingDays === null ? "" : `期限還剩 ${remainingDays} 天，但`}在${range}找不到連續 ${Math.round(duration * 100) / 100} 小時的空檔${alternativeHint}${remainingDays === null ? "，可以縮短時間或換個時段。" : "，期限內沒有足夠空檔完成這項安排，請調整期限或時長。"}`,
        };
      }

      const proposal = result[0];
      segmentProposals.push({
        ...proposal,
        ...(repeatSeriesId ? { repeatSeriesId } : {}),
        ...(parsed.fixed ? { locked: true, fixed: true } : {}),
      });
      extraBusy.set(proposal.date, [
        ...(extraBusy.get(proposal.date) ?? []),
        { start: proposal.start, end: proposal.end },
      ]);
    }

    proposals.push(...segmentProposals);
  }

  if (proposals.length === 0 && options.defaultTitle && sawSignal) {
    return planFromMessage(`${input},${options.defaultTitle}`, options);
  }
  if (proposals.length === 0) {
    return { success: false, reply: `${sawSignal ? "要安排什麼事情呢？" : "我可以幫你排行程或查空檔。"}${EXAMPLE}` };
  }
  return { success: true, proposals, usedDefaultDuration };
}

export function isDeleteRequest(input: string) {
  return /刪除|刪掉|刪了|移除|取消|隱藏/.test(input);
}

// 依句子裡的名稱、日期、時段找出可能要刪除的行程（只找候選，不直接刪除）
export function findEventsToDelete<T extends { title: string; date: string; start: number; category?: string }>(
  input: string,
  items: T[],
  now = new Date(),
): T[] {
  const normalized = input.normalize("NFKC");
  const matchAll = /所有|全部/.test(normalized);
  const dated = extractDate(normalized, now);
  let rest = dated.rest;
  const period = rest.match(/凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|晚間/)?.[0];
  if (period) rest = rest.replace(period, " ");
  const keyword = rest
    .replace(/刪除|刪掉|刪了|移除|取消|隱藏|自己|幫我|幫忙|請|麻煩|可以|我想要|我想|我要|我的|個人|小組|行事曆|行程|安排|裡面|裡的|裡|中的|所有|全部|那個|這個|一下|在|把|將|從|的|吧|嗎|[\s,。.!?！？、]/g, "")
    .trim();
  const window = periodWindow(period);
  if (!matchAll && !keyword && !dated.when.dates && !window) return [];

  const studySynonyms = /^(?:讀書|念書|唸書|看書|自習|複習|學習)$/;
  const funSynonyms = /^(?:娛樂|遊戲|休息|玩)$/;
  const todayKey = getDateKey(now);
  return items
    .filter((item) => {
      if (!keyword) return true;
      // 「小組釣魚」也能用「釣魚」找到；句子裡有多餘的字也不影響；亦支援比對類別名稱與常見同義詞
      const name = item.title.replace(/小組/g, "") || item.title;
      if (input.includes(name) || item.title.includes(keyword)) return true;
      if (item.category) {
        if (item.category.includes(keyword)) return true;
        if (studySynonyms.test(keyword) && item.category === "學習") return true;
        if (funSynonyms.test(keyword) && item.category === "娛樂") return true;
      }
      return false;
    })
    .filter((item) => !dated.when.dates || dated.when.dates.includes(item.date))
    .filter((item) => !window || (item.start >= window.start && item.start < window.end))
    // 即將到來的排前面
    .sort((left, right) => Number(left.date < todayKey) - Number(right.date < todayKey)
      || left.date.localeCompare(right.date) || left.start - right.start);
}
