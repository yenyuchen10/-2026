"use client";

import type { FormEvent } from "react";
import type { TranslationKey } from "@/lib/i18n";

type RenameGroupModalProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  renameGroupName: string;
  setRenameGroupName: (value: string) => void;
  maxGroupNameLength: number;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
};

export function RenameGroupModal({ t, renameGroupName, setRenameGroupName, maxGroupNameLength, onSubmit, onClose }: RenameGroupModalProps) {
  return (
    <form className="modal-form" onSubmit={onSubmit}>
      <label>{t("x.newGroupName")}<input autoFocus value={renameGroupName} onChange={(event) => setRenameGroupName(event.target.value)} placeholder={t("x.newGroupNamePh")} maxLength={maxGroupNameLength} /><small>{t("x.maxChars", { n: maxGroupNameLength })}</small></label>
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>{t("common.cancel")}</button><button type="submit" className="button primary">{t("x.saveName")}</button></div>
    </form>
  );
}
