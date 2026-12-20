"use client";

import type { FormEvent } from "react";
import type { TranslationKey } from "@/lib/i18n";
import type { AssistantScope, Category } from "@/lib/schedules/types";

type EventModalProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  mode: AssistantScope;
  editingEventId: string | null;
  eventTitle: string;
  setEventTitle: (value: string) => void;
  eventCategory: string;
  setEventCategory: (value: string) => void;
  categories: Category[];
  catLabel: (name: string) => string;
  eventDay: string;
  setEventDay: (value: string) => void;
  todayKey: string;
  eventStart: string;
  setEventStart: (value: string) => void;
  eventEnd: string;
  setEventEnd: (value: string) => void;
  isPastSchedule: (date: string, start: number) => boolean;
  timeToHours: (time: string) => number;
  timeToMinutes: (time: string) => number;
  getSuggestedEventTimes: (date: string, todayKey: string) => { start: string; end: string };
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onDelete: () => void;
  onClose: () => void;
};

export function EventModal({
  t,
  mode,
  editingEventId,
  eventTitle,
  setEventTitle,
  eventCategory,
  setEventCategory,
  categories,
  catLabel,
  eventDay,
  setEventDay,
  todayKey,
  eventStart,
  setEventStart,
  eventEnd,
  setEventEnd,
  isPastSchedule,
  timeToHours,
  timeToMinutes,
  getSuggestedEventTimes,
  onSubmit,
  onDelete,
  onClose,
}: EventModalProps) {
  return (
    <form className="modal-form" onSubmit={onSubmit}>
      <label>{t("form.eventTitle")}<input autoFocus value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} placeholder={t("form.eventTitlePh")} /></label>
      {(mode === "personal" || editingEventId) && <label>{t("form.category")}<select value={eventCategory} onChange={(event) => setEventCategory(event.target.value)}>{categories.map((category) => <option key={category.id} value={category.name}>{catLabel(category.name)}</option>)}</select></label>}
      <label>{t("form.date")}<input aria-label={t("form.date")} type="date" min={editingEventId ? undefined : todayKey} value={eventDay} onChange={(event) => {
        const selectedDate = event.target.value;
        setEventDay(selectedDate);
        if (selectedDate === todayKey && isPastSchedule(selectedDate, timeToHours(eventStart))) {
          const suggestedTimes = getSuggestedEventTimes(selectedDate, todayKey);
          setEventStart(suggestedTimes.start);
          if (timeToMinutes(eventEnd) <= timeToMinutes(suggestedTimes.start)) {
            setEventEnd(suggestedTimes.end);
          }
        }
      }} /></label>
      <div className="form-time-row"><label>{t("form.start")}<input type="time" value={eventStart} onChange={(event) => {
        const start = event.target.value;
        setEventStart(start);
        if (eventEnd !== "00:00" && timeToMinutes(eventEnd) <= timeToMinutes(start)) {
          const endMinutes = Math.min(timeToMinutes(start) + 60, 23 * 60 + 59);
          setEventEnd(`${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`);
        }
      }} /></label><label>{t("form.end")}<input type="time" value={eventEnd} onChange={(event) => setEventEnd(event.target.value)} /></label></div>
      <p className="modal-description">{t("form.timeNote")}</p>
      <div className="modal-actions">{editingEventId && <button type="button" className="button secondary danger" onClick={onDelete}>{t("form.deleteEvent")}</button>}<button type="button" className="button secondary" onClick={onClose}>{t("common.cancel")}</button><button type="submit" className="button primary">{t("form.saveEvent")}</button></div>
    </form>
  );
}
