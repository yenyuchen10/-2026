"use client";

import type { TranslationKey } from "@/lib/i18n";
import type { AssistantScope, PendingSlotConflict, ScheduleItem } from "@/lib/schedules/types";

type SlotConflictCardProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  mode: AssistantScope;
  pendingSlotConflict: PendingSlotConflict;
  dateWithYearLabel: (date: Date) => string;
  parseDateKey: (key: string) => Date;
  weekdayLabel: (date: Date) => string;
  titleOf: (item: ScheduleItem) => string;
  formatTime: (time: number) => string;
  chooseConflictAlternative: (alternative: PendingSlotConflict["alternatives"][number]) => void;
  keepRequestedConflictTime: () => void;
  cancelSlotConflict: () => void;
};

export function SlotConflictCard({
  t,
  mode,
  pendingSlotConflict,
  dateWithYearLabel,
  parseDateKey,
  weekdayLabel,
  titleOf,
  formatTime,
  chooseConflictAlternative,
  keepRequestedConflictTime,
  cancelSlotConflict,
}: SlotConflictCardProps) {
  return (
    <div className="proposal-card" role="alert">
      <div className="proposal-heading"><span>{t("x.slotConflictTitle")}</span></div>
      <p className="proposal-note">{t(mode === "group" ? "x.groupSlotConflictOptions" : "x.slotConflictOptions")}</p>
      <div className="proposal-table-wrap">
        <table className="proposal-summary-table">
          <thead>
            <tr>
              <th scope="col">{t("proposal.tableDate")}</th>
              <th scope="col">{t("proposal.tableEvent")}</th>
              <th scope="col">{t("proposal.tableTime")}</th>
            </tr>
          </thead>
          <tbody>
            {pendingSlotConflict.conflicts.map((item) => (
              <tr key={item.id}>
                <td>{dateWithYearLabel(parseDateKey(item.date))}（{weekdayLabel(parseDateKey(item.date))}）</td>
                <td>{titleOf(item)}</td>
                <td>{formatTime(item.start)}–{formatTime(item.end)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="proposal-table-wrap">
        <table className="proposal-summary-table">
          <thead>
            <tr>
              <th scope="col">{t("proposal.tableDate")}</th>
              <th scope="col">{t("proposal.tableTime")}</th>
              <th scope="col">{t("proposal.tableAction")}</th>
            </tr>
          </thead>
          <tbody>
            {pendingSlotConflict.alternatives.map((alternative, index) => (
              <tr key={`${alternative.proposal.date}-${alternative.proposal.start}-${index}`}>
                <td>{dateWithYearLabel(parseDateKey(alternative.proposal.date))}（{weekdayLabel(parseDateKey(alternative.proposal.date))}）</td>
                <td>{formatTime(alternative.proposal.start)}–{formatTime(alternative.proposal.end)}</td>
                <td>
                  <button
                    type="button"
                    className="proposal-cancel"
                    onClick={() => chooseConflictAlternative(alternative)}
                  >
                    {t("x.slotChoose")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pendingSlotConflict.alternatives.length === 0 && (
        <p className="proposal-note">{t("x.slotNoAlternatives")}</p>
      )}
      {!pendingSlotConflict.canReplace && (
        <p className="proposal-note">{t(mode === "group" ? "x.groupSlotCannotReplace" : "x.slotCannotReplace")}</p>
      )}
      <div className="proposal-actions">
        {pendingSlotConflict.canReplace && (
          <button className="proposal-confirm" onClick={keepRequestedConflictTime}>
            {t("x.slotReplace")}
          </button>
        )}
        <button className="proposal-cancel" onClick={cancelSlotConflict}>
          {t("proposal.cancel")}
        </button>
      </div>
    </div>
  );
}
