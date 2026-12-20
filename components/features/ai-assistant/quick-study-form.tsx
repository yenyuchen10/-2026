"use client";

import type { FormEvent } from "react";
import { Icon } from "@/components/common/icon";
import type { TranslationKey } from "@/lib/i18n";
import type { PersonaStore } from "@/lib/ai-persona";

type QuickStudyFormProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  studySubject: string;
  setStudySubject: (value: string) => void;
  studyExamDate: string;
  setStudyExamDate: (value: string) => void;
  studyChapters: string;
  setStudyChapters: (value: string) => void;
  studySessionHours: number;
  setStudySessionHours: (value: number) => void;
  todayKey: string;
  personaStore: PersonaStore;
  selectPersona: (personaId: string) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function QuickStudyForm({
  t,
  studySubject,
  setStudySubject,
  studyExamDate,
  setStudyExamDate,
  studyChapters,
  setStudyChapters,
  studySessionHours,
  setStudySessionHours,
  todayKey,
  personaStore,
  selectPersona,
  onClose,
  onSubmit,
}: QuickStudyFormProps) {
  return (
    <form className="proposal-card" onSubmit={onSubmit}>
      <div className="proposal-heading"><span><Icon name="sparkles" size={16} />{t("x.qStudy")}</span><button type="button" onClick={onClose} aria-label={t("x.closeForm")}><Icon name="close" size={15} /></button></div>
      <div className="proposal-row">
        <div style={{ width: "100%", display: "grid", gap: 6 }}>
          <input aria-label={t("x.subjectAria")} className="proposal-input" value={studySubject} onChange={(e) => setStudySubject(e.target.value)} placeholder={t("x.subjectPh")} autoFocus />
          <div className="proposal-fields">
            <input aria-label={t("x.examDateAria")} className="proposal-input" type="date" min={todayKey} value={studyExamDate} onChange={(e) => setStudyExamDate(e.target.value)} />
            <input aria-label={t("x.chaptersAria")} className="proposal-input" value={studyChapters} onChange={(e) => setStudyChapters(e.target.value)} placeholder={t("x.chaptersPh")} />
          </div>
          <div className="proposal-fields">
            <select aria-label={t("x.hoursAria")} className="proposal-input" value={studySessionHours} onChange={(e) => setStudySessionHours(Number(e.target.value))}>
              <option value={1}>{t("x.perSession", { n: 1 })}</option>
              <option value={1.5}>{t("x.perSession", { n: 1.5 })}</option>
              <option value={2}>{t("x.perSession", { n: 2 })}</option>
              <option value={3}>{t("x.perSession", { n: 3 })}</option>
            </select>
            <select aria-label={t("ai.persona")} className="proposal-input" value={personaStore.activeId} onChange={(e) => selectPersona(e.target.value)}>
              {personaStore.personas.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
      <div className="proposal-actions">
        <button type="button" className="proposal-cancel" onClick={onClose}>{t("common.cancel")}</button>
        <button type="submit" className="proposal-confirm"><Icon name="check" size={15} />{t("x.genStudy")}</button>
      </div>
    </form>
  );
}
