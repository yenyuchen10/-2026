"use client";

import type { Dispatch, FormEvent, SetStateAction } from "react";
import type { TranslationKey } from "@/lib/i18n";
import type { AiPersona, PersonaStore, PersonaTone, SavedAiPersona } from "@/lib/ai-persona";

type PersonaModalProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  personaView: "picker" | "form";
  editingPersonaId: string | null;
  personaDraft: AiPersona;
  setPersonaDraft: Dispatch<SetStateAction<AiPersona>>;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  startNewPersonaDraft: () => void;
  toneLabels: Record<PersonaTone, string>;
  personaStore: PersonaStore;
  selectPersona: (personaId: string) => void;
  editSavedPersona: (target: SavedAiPersona) => void;
  removePersona: (personaId: string) => void;
};

export function PersonaModal({
  t,
  personaView,
  editingPersonaId,
  personaDraft,
  setPersonaDraft,
  onSave,
  startNewPersonaDraft,
  toneLabels,
  personaStore,
  selectPersona,
  editSavedPersona,
  removePersona,
}: PersonaModalProps) {
  return (
    personaView === "form" ? (
      <div className="modal-form" style={{ gap: 14 }}>
        <form className="modal-form" onSubmit={onSave}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <strong style={{ fontSize: 13 }}>{editingPersonaId ? t("x.pEdit") : t("x.pNew")}</strong>
            {editingPersonaId && (
              <button type="button" className="button secondary" style={{ padding: "3px 8px", fontSize: 10 }} onClick={startNewPersonaDraft}>
                {t("x.pSwitchNew")}
              </button>
            )}
          </div>
          <label>
            {t("x.pNameLabel")}
            <input autoFocus value={personaDraft.name} onChange={(event) => setPersonaDraft((prev) => ({ ...prev, name: event.target.value }))} placeholder={t("x.pNamePh")} />
          </label>
          <label>
            {t("x.pDescLabel")}
            <textarea
              rows={2}
              value={personaDraft.description ?? ""}
              onChange={(event) => setPersonaDraft((prev) => ({ ...prev, description: event.target.value }))}
              placeholder={t("x.pDescPh")}
              style={{ width: "100%", padding: 8, borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }}
            />
          </label>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {[
              { label: t("x.pre1"), tone: "warm" as PersonaTone, strictness: 2 as const, desc: "語氣溫柔體貼，會在忙碌時給予鼓勵與貼心提醒。", catchphrase: "慢慢來沒關係，我們一起完成！" },
              { label: t("x.pre2"), tone: "energetic" as PersonaTone, strictness: 3 as const, desc: "充滿活力又像朋友一樣，陪你一起衝刺進度。", catchphrase: "衝啊！今天也要元氣滿滿！" },
              { label: t("x.pre3"), tone: "professional" as PersonaTone, strictness: 3 as const, desc: "條理分明、精準有效率，專注於時間最佳配置。", catchphrase: "已為您完成排程規劃。" },
              { label: t("x.pre4"), tone: "strict" as PersonaTone, strictness: 5 as const, desc: "絕不允許拖延，嚴格把關每一段讀書與工作進度。", catchphrase: "專心做事，不准偷懶！" },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="button secondary"
                style={{ padding: "4px 9px", fontSize: 10 }}
                onClick={() => setPersonaDraft((prev) => ({
                  ...prev,
                  tone: preset.tone,
                  strictness: preset.strictness,
                  description: preset.desc,
                  catchphrase: prev.catchphrase || preset.catchphrase,
                }))}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <label>{t("form.tone")}
              <select value={personaDraft.tone} onChange={(event) => setPersonaDraft((prev) => ({ ...prev, tone: event.target.value as PersonaTone }))}>
                {(Object.keys(toneLabels) as PersonaTone[]).map((toneKey) => (
                  <option key={toneKey} value={toneKey}>{toneLabels[toneKey]}</option>
                ))}
              </select>
            </label>
            <label>{t("form.catchphrase")}
              <input value={personaDraft.catchphrase} onChange={(event) => setPersonaDraft((prev) => ({ ...prev, catchphrase: event.target.value }))} placeholder={t("x.optional")} />
            </label>
          </div>
          <label>{t("form.strictness", { n: personaDraft.strictness })}
            <input type="range" min={1} max={5} value={personaDraft.strictness} onChange={(event) => setPersonaDraft((prev) => ({ ...prev, strictness: Number(event.target.value) as 1 | 2 | 3 | 4 | 5 }))} />
          </label>
          <div className="modal-actions">
            <button type="submit" className="button primary">{editingPersonaId ? t("x.pUpdate") : t("x.pAdd")}</button>
          </div>
        </form>
      </div>
    ) : (
      <div className="persona-picker">
        <div className="persona-picker-actions">
          <button type="button" className="button primary" onClick={startNewPersonaDraft}>{t("x.pAddNew")}</button>
        </div>
        <div className="persona-picker-list">
          {personaStore.personas.map((item) => {
            const isActive = item.id === personaStore.activeId;
            return (
              <div key={item.id} className={`persona-list-item ${isActive ? "is-active" : ""}`}>
                <button
                  type="button"
                  className="persona-picker-select"
                  aria-label={`${t("x.pChoose")} ${item.name}`}
                  onClick={() => selectPersona(item.id)}
                >
                  <span className="persona-picker-name">
                    <strong>{item.name}</strong>
                    {item.isDefault && <span>{t("x.pBuiltin")}</span>}
                    {isActive && <span className="persona-active-badge">{t("x.pActive")}</span>}
                  </span>
                  <small>{t("ai.strict", { tone: toneLabels[item.tone], n: item.strictness })}{item.description ? `・${item.description}` : ""}</small>
                </button>
                <div className="persona-picker-item-actions">
                  {!isActive && <button type="button" className="button secondary" onClick={() => selectPersona(item.id)}>{t("x.pChoose")}</button>}
                  <button type="button" className="button secondary" onClick={() => editSavedPersona(item)}>{t("x.pEditBtn")}</button>
                  {!item.isDefault && <button type="button" className="button secondary danger" onClick={() => removePersona(item.id)}>{t("delete.one")}</button>}
                </div>
              </div>
            );
          })}
        </div>
        <small className="persona-picker-note">{t("x.pKeepNote")}</small>
      </div>
    )
  );
}
