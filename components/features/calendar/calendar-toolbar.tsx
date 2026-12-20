"use client";

import type { PointerEventHandler } from "react";
import { Icon } from "@/components/common/icon";
import type { Lang, TranslationKey } from "@/lib/i18n";
import type { AssistantScope, GroupInfo } from "@/lib/schedules/types";
import type { CalendarView } from "@/lib/calendar";

type CalendarToolbarProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  calendarView: CalendarView;
  onPointerDown: PointerEventHandler<HTMLDivElement>;
  onPointerUp: PointerEventHandler<HTMLDivElement>;
  onPointerCancel: PointerEventHandler<HTMLDivElement>;
  onPointerLeave: PointerEventHandler<HTMLDivElement>;
  onSelectWeek: () => void;
  onSelectMonth: () => void;
  onToday: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onCommonAvailability: () => void;
  onShowFilterHint: () => void;
  dateLabel: (date: Date) => string;
  dates: Date[];
  formatMonthYear: (date: Date, lang: Lang) => string;
  anchorDate: Date;
  lang: Lang;
  mode: AssistantScope;
  activeGroup: GroupInfo | undefined;
};

export function CalendarToolbar({
  t,
  calendarView,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  onSelectWeek,
  onSelectMonth,
  onToday,
  onPrevious,
  onNext,
  onCommonAvailability,
  onShowFilterHint,
  dateLabel,
  dates,
  formatMonthYear,
  anchorDate,
  lang,
  mode,
  activeGroup,
}: CalendarToolbarProps) {
  return (
    <div
      className="calendar-toolbar"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onPointerLeave={onPointerLeave}
    >
      <div className="view-switch" aria-label={t("cal.view")}>
        <button
          aria-pressed={calendarView === "week"}
          className={calendarView === "week" ? "view-current" : ""}
          onClick={onSelectWeek}
          type="button"
        >
          {t("cal.week")}
        </button>
        <button
          aria-pressed={calendarView === "month"}
          className={calendarView === "month" ? "view-current" : ""}
          onClick={onSelectMonth}
          type="button"
        >
          {t("cal.month")}
        </button>
      </div>
      <button
        className="today-button"
        onClick={onToday}
        type="button"
      >
        {t("cal.today")}
      </button>
      <div className="calendar-navigation">
        <button
          aria-label={calendarView === "week" ? t("cal.prevWeek") : t("cal.prevMonth")}
          className="icon-button"
          onClick={onPrevious}
          type="button"
        >
          <span className="flip-icon"><Icon name="chevron" size={17} /></span>
        </button>
        <span aria-live="polite" className="week-range">
          {calendarView === "week"
            ? `${dateLabel(dates[0])} — ${dateLabel(dates[6])}`
            : formatMonthYear(anchorDate, lang)}
        </span>
        <button
          aria-label={calendarView === "week" ? t("cal.nextWeek") : t("cal.nextMonth")}
          className="icon-button"
          onClick={onNext}
          type="button"
        >
          <Icon name="chevron" size={17} />
        </button>
      </div>
      <div className="toolbar-spacer" />
      {mode === "group" && activeGroup && <button className="button quiet-button" onClick={onCommonAvailability}><Icon name="filter" size={16} />{t("cal.commonSlots")}</button>}
      <button className="icon-button toolbar-filter" aria-label={t("cal.showFilter")} onClick={onShowFilterHint}><Icon name="filter" size={17} /></button>
    </div>
  );
}
