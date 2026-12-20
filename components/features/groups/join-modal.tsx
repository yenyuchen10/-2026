"use client";

import type { FormEvent } from "react";
import type { TranslationKey } from "@/lib/i18n";

type JoinModalProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  joinLink: string;
  setJoinLink: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
};

export function JoinModal({ t, joinLink, setJoinLink, onSubmit, onClose }: JoinModalProps) {
  return (
    <form className="modal-form" onSubmit={onSubmit}>
      <p className="modal-description">{t("form.joinDesc")}</p>
      <label>{t("form.inviteLink")}<input autoFocus value={joinLink} onChange={(event) => setJoinLink(event.target.value)} placeholder={t("form.inviteLinkPh")} /></label>
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>{t("common.cancel")}</button><button type="submit" className="button primary">{t("form.join")}</button></div>
    </form>
  );
}
