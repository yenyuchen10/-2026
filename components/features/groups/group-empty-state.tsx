"use client";

import { Icon } from "@/components/common/icon";
import type { TranslationKey } from "@/lib/i18n";

type GroupEmptyStateProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  setModal: (modal: "group" | "join") => void;
};

export function GroupEmptyState({ t, setModal }: GroupEmptyStateProps) {
  return (
    <section className="group-empty-state">
      <span className="group-empty-icon"><Icon name="users" size={24} /></span>
      <h2>{t("empty.title")}</h2>
      <p>{t("empty.body")}</p>
      <button className="button primary" onClick={() => setModal("group")}><Icon name="plus" size={16} />{t("side.createGroup")}</button>
      <button className="button secondary" onClick={() => setModal("join")}><Icon name="users" size={16} />{t("side.joinByLink")}</button>
    </section>
  );
}
