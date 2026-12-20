"use client";

import type { MouseEventHandler, ReactNode } from "react";
import { Icon } from "@/components/common/icon";
import type { TranslationKey } from "@/lib/i18n";

export type ModalName = "event" | "category" | "group" | "rename-group" | "join" | "persona" | null;

type ModalShellProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  modal: Exclude<ModalName, null>;
  editingEventId: string | null;
  editingCategoryId: string | null;
  personaView: "picker" | "form";
  editingPersonaId: string | null;
  onBackdropMouseDown: MouseEventHandler<HTMLDivElement>;
  onClose: () => void;
  children: ReactNode;
};

export function ModalShell({
  t,
  modal,
  editingEventId,
  editingCategoryId,
  personaView,
  editingPersonaId,
  onBackdropMouseDown,
  onClose,
  children,
}: ModalShellProps) {
  return (
    <div className="modal-backdrop" onMouseDown={onBackdropMouseDown}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-header">
          <div><div className="modal-eyebrow">{modal === "event" ? t("modal.event.eyebrow") : modal === "category" ? t("modal.category.eyebrow") : modal === "persona" ? t("modal.persona.eyebrow") : modal === "rename-group" ? t("x.renameEyebrow") : t("modal.group.eyebrow")}</div><h2 id="modal-title">{modal === "event" ? (editingEventId ? t("modal.event.edit") : t("modal.event.new")) : modal === "category" ? (editingCategoryId ? t("modal.category.edit") : t("modal.category.new")) : modal === "persona" ? (personaView === "form" ? (editingPersonaId ? t("x.pEdit") : t("x.pNew")) : t("x.pPickerTitle")) : modal === "rename-group" ? t("x.renameTitle") : modal === "join" ? t("modal.join.title") : t("modal.group.title")}</h2></div>
          <button className="icon-button subtle" onClick={onClose} aria-label={t("common.close")}><Icon name="close" /></button>
        </div>
        {children}
      </section>
    </div>
  );
}
