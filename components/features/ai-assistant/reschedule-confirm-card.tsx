"use client";

import { Icon } from "@/components/common/icon";
import type { TranslationKey } from "@/lib/i18n";
import type { Category, PendingReschedule } from "@/lib/schedules/types";
import type { House, neonColor } from "@/lib/theme";

type RescheduleConfirmCardProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  pendingReschedule: PendingReschedule;
  parseDateKey: (key: string) => Date;
  dateLabel: (date: Date) => string;
  formatTime: (time: number) => string;
  neonColor: typeof neonColor;
  categories: Category[];
  house: House;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
};

export function RescheduleConfirmCard({
  t,
  pendingReschedule,
  parseDateKey,
  dateLabel,
  formatTime,
  neonColor,
  categories,
  house,
  onCancel,
  onConfirm,
}: RescheduleConfirmCardProps) {
  return (
    <div className="proposal-card" role="alert">
      <div className="proposal-heading"><span>{t("x.rescheduleConfirmTitle")}</span></div>
      <p className="proposal-note">{t("x.rescheduleConfirmBody")}</p>
      {pendingReschedule.movements.map(({ item, date, start, end }) => (
        <div className="proposal-row" key={item.id}>
          <span className="proposal-color" style={{ backgroundColor: neonColor(item, categories, house) }} />
          <div>
            <strong>{item.title}</strong>
            <small>
              {dateLabel(parseDateKey(item.date))} {formatTime(item.start)}–{formatTime(item.end)}
              {" → "}
              {dateLabel(parseDateKey(date))} {formatTime(start)}–{formatTime(end)}
            </small>
          </div>
        </div>
      ))}
      <div className="proposal-actions">
        <button className="proposal-cancel" onClick={onCancel}>{t("x.rescheduleCancel")}</button>
        <button className="proposal-confirm" onClick={() => void onConfirm()}>
          <Icon name="check" size={15} />{t("x.rescheduleConfirm")}
        </button>
      </div>
    </div>
  );
}
