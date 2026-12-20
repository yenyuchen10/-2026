"use client";

import type { Category, ScheduleItem } from "@/lib/schedules/types";
import type { CalendarView } from "@/lib/calendar";
import type { Lang, TranslationKey } from "@/lib/i18n";
import type { House, itemColor, neonCardStyle, neonColor } from "@/lib/theme";
import type { layoutLanes } from "@/lib/schedules/layout";

type CalendarGridProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  calendarView: CalendarView;
  dates: Date[];
  lang: Lang;
  weekdayNames: Record<Lang, string[]>;
  getDateKey: (date: Date) => string;
  todayKey: string;
  anchorDate: Date;
  dateLabel: (date: Date) => string;
  weekdayLabel: (date: Date) => string;
  titleOf: (item: ScheduleItem) => string;
  hours: number[];
  hourHeight: number;
  dayStart: number;
  visibleItems: ScheduleItem[];
  categories: Category[];
  memberNeonColors: Record<string, string>;
  house: House;
  layoutLanes: typeof layoutLanes;
  itemColor: typeof itemColor;
  neonCardStyle: typeof neonCardStyle;
  neonColor: typeof neonColor;
  formatTime: (time: number) => string;
  memberName: (id?: string) => string;
  onItemClick: (item: ScheduleItem) => void;
};

export function CalendarGrid({
  t,
  calendarView,
  dates,
  lang,
  weekdayNames,
  getDateKey,
  todayKey,
  anchorDate,
  dateLabel,
  weekdayLabel,
  titleOf,
  hours,
  hourHeight,
  dayStart,
  visibleItems,
  categories,
  memberNeonColors,
  house,
  layoutLanes,
  itemColor,
  neonCardStyle,
  neonColor,
  formatTime,
  memberName,
  onItemClick,
}: CalendarGridProps) {
  return (
    <div className="calendar-card">
      <div className="calendar-scroll">
        {calendarView === "week" ? (
          <div aria-label={t("cal.weekGrid")} className="calendar-grid" role="grid">
            <div className="calendar-corner"><span>GMT+8</span></div>
            {dates.map((date) => (
              <div className={`day-heading ${getDateKey(date) === todayKey ? "is-today" : ""}`} key={getDateKey(date)}>
                <span>{weekdayLabel(date)}</span><strong>{dateLabel(date)}</strong>
                {getDateKey(date) === todayKey && <i />}
              </div>
            ))}
            <div className="time-column" style={{ height: hours.length * hourHeight }}>
              {hours.map((hour) => <div className="hour-label" key={hour}>{String(hour).padStart(2, "0")}:00</div>)}
            </div>
            {dates.map((date) => (
              <div className="day-column" key={getDateKey(date)} style={{ height: hours.length * hourHeight }}>
                {hours.map((hour) => <div className="hour-cell" key={hour} />)}
                {layoutLanes(visibleItems.filter((item) => item.date === getDateKey(date))).map(({ item, lane, lanes }) => {
                  const color = itemColor(item, categories, memberNeonColors);
                  return (
                    <button
                      key={item.id}
                      className={`event-card ${item.masked ? "masked-card" : ""} ${item.group ? "group-card" : ""}`}
                      title={item.masked ? t("cal.busyOf", { name: memberName(item.ownerId) }) : titleOf(item)}
                      style={{
                        left: `calc(${(lane / lanes) * 100}% + 2px)`,
                        right: "auto",
                        width: `calc(${100 / lanes}% - 4px)`,
                        top: `${(Math.max(item.start, dayStart) - dayStart) * hourHeight + 2}px`,
                        height: `${Math.max((item.end - Math.max(item.start, dayStart)) * hourHeight - 4, 36)}px`,
                        ...(item.masked
                          ? { backgroundColor: color.softColor, borderLeftColor: color.color }
                          : neonCardStyle(neonColor(item, categories, house))),
                      }}
                      onClick={() => onItemClick(item)}
                    >
                      <span className="event-title" style={item.masked ? undefined : { color: `color-mix(in srgb, ${neonColor(item, categories, house)} 72%, #fff)`, textShadow: "0 1px 2px rgba(0, 0, 0, 0.45)" }}>{titleOf(item)}</span>
                      <span className="event-time" style={item.masked ? undefined : { color: "rgba(255, 255, 255, 0.72)", textShadow: "0 1px 2px rgba(0, 0, 0, 0.45)" }}>{formatTime(item.start)} – {formatTime(item.end)}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        ) : (
          <div className="month-grid" role="grid" aria-label={t("cal.monthGrid")}>
            {weekdayNames[lang].map((day) => (
              <div className="month-weekday" key={day} role="columnheader">{day}</div>
            ))}
            {dates.map((date) => {
              const dateItems = visibleItems.filter((item) => item.date === getDateKey(date));
              const isOutsideMonth = date.getMonth() !== anchorDate.getMonth();
              return (
                <div
                  aria-label={`${weekdayLabel(date)} ${dateLabel(date)}`}
                  className={`month-day ${isOutsideMonth ? "outside-month" : ""} ${getDateKey(date) === todayKey ? "is-today" : ""}`}
                  key={getDateKey(date)}
                  role="gridcell"
                >
                  <span className="month-day-number">{date.getDate()}</span>
                  <div className="month-day-events">
                    {dateItems.slice(0, 3).map((item) => (
                      <span
                        className={`month-event ${item.masked ? "masked" : ""} ${item.group ? "group" : ""}`}
                        key={item.id}
                        style={{
                          ...(item.masked
                            ? { borderLeftColor: itemColor(item, categories, memberNeonColors).color }
                            : neonCardStyle(neonColor(item, categories, house))),
                        }}
                        title={`${titleOf(item)}・${dateLabel(date)} ${String(Math.floor(item.start)).padStart(2, "0")}:${item.start % 1 ? "30" : "00"}`}
                      >
                        {titleOf(item)}
                      </span>
                    ))}
                    {dateItems.length > 3 && (
                      <span className="month-more">{t("cal.more", { n: dateItems.length - 3 })}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="calendar-footnote"><span>{t("cal.total", { n: visibleItems.length })}</span><span>{t("cal.tz")}</span></div>
    </div>
  );
}
