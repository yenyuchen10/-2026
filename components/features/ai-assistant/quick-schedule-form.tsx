"use client";

import type { FormEvent } from "react";
import { Icon } from "@/components/common/icon";
import type { TranslationKey } from "@/lib/i18n";

export type QuickScheduleRow = { title: string; date: string; period: string; duration: number };

type QuickScheduleFormProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  quickRows: QuickScheduleRow[];
  todayKey: string;
  updateQuickRow: (index: number, change: Partial<QuickScheduleRow>) => void;
  removeQuickRow: (index: number) => void;
  addQuickRow: () => void;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function QuickScheduleForm({
  t,
  quickRows,
  todayKey,
  updateQuickRow,
  removeQuickRow,
  addQuickRow,
  onClose,
  onSubmit,
}: QuickScheduleFormProps) {
  return (
    <form className="proposal-card" onSubmit={onSubmit}>
      <div className="proposal-heading"><span><Icon name="sparkles" size={16} />{t("x.quickSchedTitle")}</span><button type="button" onClick={onClose} aria-label={t("common.close")}><Icon name="close" size={15} /></button></div>
      <p className="proposal-note">{t("x.quickSchedNote")}</p>
      {quickRows.map((row, idx) => (
        <div className="proposal-row" key={idx}>
          <div style={{ width: "100%", display: "grid", gap: 5 }}>
            <div style={{ display: "flex", gap: 4 }}>
              <input aria-label={t("x.itemAria", { n: idx + 1 })} className="proposal-input" value={row.title} onChange={(e) => updateQuickRow(idx, { title: e.target.value })} placeholder={idx === 0 ? t("x.itemPh1") : t("x.itemPh2")} />
              {quickRows.length > 1 && <button type="button" className="icon-button subtle" aria-label={t("x.removeRow")} onClick={() => removeQuickRow(idx)}><Icon name="close" size={13} /></button>}
            </div>
            <div className="proposal-fields">
              <input aria-label={t("form.date")} className="proposal-input" type="date" min={todayKey} value={row.date} onChange={(e) => updateQuickRow(idx, { date: e.target.value })} />
              <select aria-label={t("x.periodAria")} className="proposal-input" value={row.period} onChange={(e) => updateQuickRow(idx, { period: e.target.value })}>
                <option value="上午">{t("x.morning")}</option>
                <option value="下午">{t("x.afternoon")}</option>
                <option value="晚上">{t("x.evening")}</option>
                <option value="不限">{t("x.anytime")}</option>
              </select>
              <select aria-label={t("x.durationAria")} className="proposal-input" value={row.duration} onChange={(e) => updateQuickRow(idx, { duration: Number(e.target.value) })}>
                <option value={0.5}>{t("x.hours", { n: 0.5 })}</option>
                <option value={1}>{t("x.hours", { n: 1 })}</option>
                <option value={1.5}>{t("x.hours", { n: 1.5 })}</option>
                <option value={2}>{t("x.hours", { n: 2 })}</option>
                <option value={3}>{t("x.hours", { n: 3 })}</option>
              </select>
            </div>
          </div>
        </div>
      ))}
      <div className="proposal-actions">
        <button type="button" className="proposal-cancel" onClick={addQuickRow}>{t("x.addRow")}</button>
        <button type="submit" className="proposal-confirm"><Icon name="check" size={15} />{t("x.genSchedule")}</button>
      </div>
    </form>
  );
}
