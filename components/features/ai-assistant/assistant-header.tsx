"use client";

import { Icon } from "@/components/common/icon";
import type { TranslationKey } from "@/lib/i18n";
import type { AssistantScope } from "@/lib/schedules/types";
import type { AiPersona } from "@/lib/ai-persona";

type AssistantHeaderProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  persona: AiPersona;
  mode: AssistantScope;
  TONE_LABELS: Record<AiPersona["tone"], string>;
  openPersonaPicker: () => void;
  onClose: () => void;
  switchToPersonalMode: () => void;
  switchToGroupMode: () => void;
};

export function AssistantHeader({
  t,
  persona,
  mode,
  TONE_LABELS,
  openPersonaPicker,
  onClose,
  switchToPersonalMode,
  switchToGroupMode,
}: AssistantHeaderProps) {
  return (
    <>
      <div className="assistant-head">
        <div className="assistant-title" style={{ minWidth: 0 }}>
          <span className="assistant-mark" style={{ flexShrink: 0 }}><Icon name="sparkles" size={19} /></span>
          <div style={{ minWidth: 0 }}>
            <strong style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{persona.name}</strong>
            <small style={{ whiteSpace: "nowrap" }}>{t("ai.strict", { tone: TONE_LABELS[persona.tone], n: persona.strictness })}</small>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          <button type="button" className="button secondary" style={{ whiteSpace: "nowrap", padding: "6px 10px" }} onClick={openPersonaPicker}>{t("ai.persona")}</button>
          <button className="icon-button subtle" onClick={onClose} aria-label={t("ai.close")}><Icon name="close" size={18} /></button>
        </div>
      </div>
      <button
        type="button"
        className="assistant-persona-current"
        aria-label={t("x.currentPersona", { name: persona.name })}
        aria-haspopup="dialog"
        onClick={openPersonaPicker}
      >
        {persona.name}
      </button>
      <div className="assistant-mode-bar" role="group" aria-label={t("ai.chatScope")}>
        <button
          type="button"
          className={`mode-pill ${mode === "personal" ? "active" : ""}`}
          aria-pressed={mode === "personal"}
          onClick={switchToPersonalMode}
        >
          {t("nav.personal")}
        </button>
        <button
          type="button"
          className={`mode-pill ${mode === "group" ? "active" : ""}`}
          aria-pressed={mode === "group"}
          onClick={switchToGroupMode}
        >
          {t("nav.group")}
        </button>
      </div>
    </>
  );
}
