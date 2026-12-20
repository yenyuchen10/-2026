"use client";

import type { FormEvent } from "react";
import { Icon } from "@/components/common/icon";
import type { TranslationKey } from "@/lib/i18n";

export type AvailabilityScope =
  | "this-week"
  | "next-week"
  | "today"
  | "tomorrow"
  | "this-month"
  | "next-month"
  | "this-year"
  | "next-year";

type QuickAvailabilityFormProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  availScope: AvailabilityScope;
  setAvailScope: (value: AvailabilityScope) => void;
  availPeriod: string;
  setAvailPeriod: (value: string) => void;
  availDuration: number;
  setAvailDuration: (value: number) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function QuickAvailabilityForm({
  t,
  availScope,
  setAvailScope,
  availPeriod,
  setAvailPeriod,
  availDuration,
  setAvailDuration,
  onClose,
  onSubmit,
}: QuickAvailabilityFormProps) {
  return (
    <form className="proposal-card" onSubmit={onSubmit}>
      <div className="proposal-heading"><span><Icon name="sparkles" size={16} />{t("x.availTitle")}</span><button type="button" onClick={onClose} aria-label={t("common.close")}><Icon name="close" size={15} /></button></div>
      <div className="proposal-row">
        <div style={{ width: "100%", display: "grid", gap: 6 }}>
          <div className="proposal-fields">
            <select aria-label={t("x.scopeAria")} className="proposal-input" value={availScope} onChange={(e) => setAvailScope(e.target.value as AvailabilityScope)}>
              <option value="today">{t("cal.today")}</option>
              <option value="tomorrow">{t("x.tomorrow")}</option>
              <option value="this-week">{t("x.thisWeek")}</option>
              <option value="next-week">{t("x.nextWeek")}</option>
              <option value="this-month">{t("x.thisMonth")}</option>
              <option value="next-month">{t("x.nextMonth")}</option>
              <option value="this-year">{t("x.thisYear")}</option>
              <option value="next-year">{t("x.nextYear")}</option>
            </select>
            <select aria-label={t("x.periodPrefAria")} className="proposal-input" value={availPeriod} onChange={(e) => setAvailPeriod(e.target.value)}>
              <option value="不限">{t("x.allDay")}</option>
              <option value="上午">{t("x.morning")}</option>
              <option value="下午">{t("x.afternoon")}</option>
              <option value="晚上">{t("x.evening")}</option>
            </select>
            <select aria-label={t("x.needHoursAria")} className="proposal-input" value={availDuration} onChange={(e) => setAvailDuration(Number(e.target.value))}>
              <option value={0.5}>{t("x.hours", { n: 0.5 })}</option>
              <option value={1}>{t("x.hours", { n: 1 })}</option>
              <option value={1.5}>{t("x.hours", { n: 1.5 })}</option>
              <option value={2}>{t("x.hours", { n: 2 })}</option>
              <option value={3}>{t("x.hours", { n: 3 })}</option>
              <option value={4}>{t("x.hours", { n: 4 })}</option>
            </select>
          </div>
        </div>
      </div>
      <div className="proposal-actions">
        <button type="button" className="proposal-cancel" onClick={onClose}>{t("common.cancel")}</button>
        <button type="submit" className="proposal-confirm"><Icon name="check" size={15} />{t("x.searchSlots")}</button>
      </div>
    </form>
  );
}
