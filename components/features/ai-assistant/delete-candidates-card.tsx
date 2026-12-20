"use client";

import { Icon } from "@/components/common/icon";
import type { TranslationKey } from "@/lib/i18n";
import type { Category, GroupInfo, ScheduleItem } from "@/lib/schedules/types";
import type { House, neonColor } from "@/lib/theme";

type DeleteCandidatesCardProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  deleteCandidates: ScheduleItem[];
  groups: GroupInfo[];
  hiddenIds: string[];
  dateLabel: (date: Date) => string;
  parseDateKey: (key: string) => Date;
  weekdayLabel: (date: Date) => string;
  formatTime: (time: number) => string;
  catLabel: (name: string) => string;
  neonColor: typeof neonColor;
  categories: Category[];
  house: House;
  onClose: () => void;
  hideFromPersonal: (item: ScheduleItem) => void;
  removeItem: (item: ScheduleItem) => Promise<void>;
  onCancel: () => void;
  removeAllCandidates: () => Promise<void>;
};

export function DeleteCandidatesCard({
  t,
  deleteCandidates,
  groups,
  hiddenIds,
  dateLabel,
  parseDateKey,
  weekdayLabel,
  formatTime,
  catLabel,
  neonColor,
  categories,
  house,
  onClose,
  hideFromPersonal,
  removeItem,
  onCancel,
  removeAllCandidates,
}: DeleteCandidatesCardProps) {
  return (
    <div className="proposal-card">
      <div className="proposal-heading"><span>{t("delete.title")}</span><button onClick={onClose} aria-label={t("delete.cancelAria")}><Icon name="close" size={15} /></button></div>
      {deleteCandidates.map((item) => (
        <div className="proposal-row" key={item.id}>
          <span className="proposal-color" style={{ backgroundColor: neonColor(item, categories, house) }} />
          <div><strong>{item.title}</strong><small>{dateLabel(parseDateKey(item.date))}（{weekdayLabel(parseDateKey(item.date))}）{formatTime(item.start)} – {formatTime(item.end)}・{item.group ? t("delete.group", { name: groups.find((group) => group.id === item.groupId)?.name ?? "" }) : catLabel(item.category)}</small></div>
          <span style={{ display: "grid", gap: 4 }}>
            {item.group && !hiddenIds.includes(item.id) && <button type="button" className="button secondary" onClick={() => hideFromPersonal(item)}>{t("delete.hideForMe")}</button>}
            <button type="button" className="button secondary danger" style={{ marginRight: 0 }} onClick={() => removeItem(item)}>{item.group ? t("delete.everyone") : t("delete.one")}</button>
          </span>
        </div>
      ))}
      {deleteCandidates.length > 1 && (
        <div className="proposal-actions">
          <button type="button" className="proposal-cancel" onClick={onCancel}>{t("common.cancel")}</button>
          <button type="button" className="button secondary danger" style={{ marginRight: 0 }} onClick={() => void removeAllCandidates()}>
            {t("x.deleteAll", { n: deleteCandidates.length })}
          </button>
        </div>
      )}
    </div>
  );
}
