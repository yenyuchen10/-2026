"use client";

import type { FormEvent } from "react";
import { Icon } from "@/components/common/icon";
import type { TranslationKey } from "@/lib/i18n";

type AssistantInputProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  draft: string;
  setDraft: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function AssistantInput({ t, draft, setDraft, onSubmit }: AssistantInputProps) {
  return (
    <>
      <form className="assistant-input-area" onSubmit={onSubmit}>
        <label className="sr-only" htmlFor="assistant-prompt">{t("ai.promptLabel")}</label>
        <textarea id="assistant-prompt" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={t("ai.placeholder")} rows={2} />
        <div className="input-bottom"><span>{t("x.enterNewline")}</span><button type="submit" disabled={!draft.trim()} aria-label={t("ai.send")}><Icon name="arrow" size={17} /></button></div>
      </form>
      <div className="assistant-disclaimer">{t("ai.disclaimer")}</div>
    </>
  );
}
