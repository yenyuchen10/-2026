"use client";

import { Icon } from "@/components/common/icon";
import type { TranslationKey } from "@/lib/i18n";
import type { Category, LongRepeatSeries, Proposal, ScheduleItem } from "@/lib/schedules/types";
import type { House, neonColor } from "@/lib/theme";

type ProposalCardProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  proposal: Proposal[];
  replacementTarget: ScheduleItem | null;
  longRepeatSeries: Map<string, LongRepeatSeries>;
  titleOf: (item: ScheduleItem) => string;
  dateWithYearLabel: (date: Date) => string;
  weekdayLabel: (date: Date) => string;
  parseDateKey: (key: string) => Date;
  formatTime: (time: number) => string;
  hasProposalConflict: (suggestion: Proposal) => boolean;
  neonColor: typeof neonColor;
  categories: Category[];
  house: House;
  todayKey: string;
  catLabel: (name: string) => string;
  timeToHours: (time: string) => number;
  updateProposal: (index: number, change: Partial<Proposal>) => void;
  updateRepeatSeriesDates: (seriesId: string, startDate: string, endDate: string, changedBound: "start" | "end") => void;
  removeProposalRow: (index: number, repeatSeriesId: string | undefined) => void;
  onCancel: () => void;
  onSuggestAnother: () => void;
  onConfirm: () => Promise<void>;
};

export function ProposalCard({
  t,
  proposal,
  replacementTarget,
  longRepeatSeries,
  titleOf,
  dateWithYearLabel,
  weekdayLabel,
  parseDateKey,
  formatTime,
  hasProposalConflict,
  neonColor,
  categories,
  house,
  todayKey,
  catLabel,
  timeToHours,
  updateProposal,
  updateRepeatSeriesDates,
  removeProposalRow,
  onCancel,
  onSuggestAnother,
  onConfirm,
}: ProposalCardProps) {
  return (
    <div className="proposal-card">
      <div className="proposal-heading"><span><Icon name="sparkles" size={16} />{t("proposal.title")}</span><button onClick={onCancel} aria-label={t("proposal.cancelAria")}><Icon name="close" size={15} /></button></div>
      <p className="proposal-note">{t("proposal.note")}</p>
      {replacementTarget && (
        <p className="proposal-note">
          {t("x.replacementNotice", { title: titleOf(replacementTarget) })}
        </p>
      )}
      {proposal.some((item) => item.fixed) && <p className="proposal-note">{t("proposal.fixedHorizon")}</p>}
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
            {proposal.map((item, index) => {
              const series = item.repeatSeriesId
                ? longRepeatSeries.get(item.repeatSeriesId)
                : undefined;
              if (series && index !== series.indices[0]) return null;
              const first = series?.items[0] ?? item;
              const last = series?.items.at(-1) ?? item;
              const dateRange = series
                ? `${dateWithYearLabel(parseDateKey(first.date))}（${weekdayLabel(parseDateKey(first.date))}）–${dateWithYearLabel(parseDateKey(last.date))}（${weekdayLabel(parseDateKey(last.date))}）`
                : item.date
                  ? `${dateWithYearLabel(parseDateKey(item.date))}（${weekdayLabel(parseDateKey(item.date))}）`
                  : "";
              return (
                <tr key={`summary-${item.repeatSeriesId ?? index}`}>
                  <td>{dateRange}</td>
                  <td>{item.title}</td>
                  <td>{formatTime(item.start)}–{formatTime(item.end)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {proposal.map((item, index) => {
        const series = item.repeatSeriesId
          ? longRepeatSeries.get(item.repeatSeriesId)
          : undefined;
        if (series && index !== series.indices[0]) return null;
        const first = series?.items[0] ?? item;
        const last = series?.items.at(-1) ?? item;
        const conflict = series
          ? series.items.some((entry) => hasProposalConflict(entry))
          : hasProposalConflict(item);
        return (
          <div className="proposal-row" key={item.repeatSeriesId ?? index}>
            <span className="proposal-color" style={{ backgroundColor: neonColor(item, categories, house) }} />
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input aria-label={t("proposal.titleAria")} className="proposal-input" value={item.title} onChange={(event) => updateProposal(index, { title: event.target.value })} />
              </div>
              {series ? (
                <>
                  <div className="proposal-fields">
                    <input aria-label={t("proposal.startDateAria")} className="proposal-input" type="date" min={todayKey} value={first.date} onChange={(event) => updateRepeatSeriesDates(series.id, event.target.value, last.date, "start")} />
                    <input aria-label={t("proposal.endDateAria")} className="proposal-input" type="date" min={todayKey} value={last.date} onChange={(event) => updateRepeatSeriesDates(series.id, first.date, event.target.value, "end")} />
                  </div>
                  {!item.group && (
                    <div className="proposal-fields">
                      <select aria-label={t("proposal.categoryAria")} className="proposal-input" value={item.category} onChange={(event) => updateProposal(index, { category: event.target.value })}>
                        {categories.map((category) => <option key={category.id} value={category.name}>{catLabel(category.name)}</option>)}
                      </select>
                    </div>
                  )}
                </>
              ) : (
                <div className="proposal-fields">
                  <input aria-label={t("proposal.dateAria")} className="proposal-input" type="date" min={todayKey} value={item.date} onChange={(event) => updateProposal(index, { date: event.target.value })} />
                  {!item.group && <select aria-label={t("proposal.categoryAria")} className="proposal-input" value={item.category} onChange={(event) => updateProposal(index, { category: event.target.value })}>{categories.map((category) => <option key={category.id} value={category.name}>{catLabel(category.name)}</option>)}</select>}
                </div>
              )}
              <div className="proposal-fields">
                <input aria-label={t("proposal.startAria")} className="proposal-input" type="time" value={formatTime(item.start)} onChange={(event) => { if (event.target.value) updateProposal(index, { start: timeToHours(event.target.value) }); }} />
                <input aria-label={t("proposal.endAria")} className="proposal-input" type="time" value={item.end >= 24 ? "00:00" : formatTime(item.end)} onChange={(event) => { if (event.target.value) updateProposal(index, { end: event.target.value === "00:00" ? 24 : timeToHours(event.target.value) }); }} />
              </div>
              <small>{series ? `${dateWithYearLabel(parseDateKey(first.date))}–${dateWithYearLabel(parseDateKey(last.date))}` : `${dateWithYearLabel(parseDateKey(item.date))}（${weekdayLabel(parseDateKey(item.date))}）`} {conflict ? t("proposal.conflict") : t("proposal.ok")}</small>
            </div>
            <button
              type="button"
              className="proposal-remove"
              aria-label={t("proposal.removeItem", { n: index + 1 })}
              onClick={() => removeProposalRow(index, series?.id)}
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        );
      })}
      <div className="proposal-actions"><button className="proposal-cancel" onClick={onCancel}>{t("proposal.cancel")}</button><button className="proposal-cancel" onClick={onSuggestAnother}>{t("proposal.another")}</button><button className="proposal-confirm" onClick={() => void onConfirm()}><Icon name="check" size={15} />{t("proposal.confirm")}</button></div>
    </div>
  );
}
