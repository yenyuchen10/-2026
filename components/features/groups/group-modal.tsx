"use client";

import type { FormEvent } from "react";
import type { TranslationKey } from "@/lib/i18n";

type GroupModalProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  groupName: string;
  setGroupName: (value: string) => void;
  maxGroupNameLength: number;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
};

export function GroupModal({ t, groupName, setGroupName, maxGroupNameLength, onSubmit, onClose }: GroupModalProps) {
  return (
    <form className="modal-form" onSubmit={onSubmit}>
      <p className="modal-description">{t("form.groupDesc")}</p>
      <label>{t("form.groupName")}<input autoFocus aria-describedby="group-name-hint" value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder={t("form.groupNamePh")} maxLength={maxGroupNameLength} /><small id="group-name-hint">{t("form.groupHint", { n: maxGroupNameLength })}</small></label>
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>{t("common.cancel")}</button><button type="submit" className="button primary">{t("form.createGroup")}</button></div>
    </form>
  );
}
