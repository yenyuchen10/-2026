"use client";

import type { FormEvent } from "react";
import type { TranslationKey } from "@/lib/i18n";

type CategoryModalProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  categoryName: string;
  setCategoryName: (value: string) => void;
  categoryColor: string;
  setCategoryColor: (value: string) => void;
  categoryPalette: string[];
  neonColors: string[];
  editingCategoryId: string | null;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onDelete: () => void;
  onClose: () => void;
};

export function CategoryModal({
  t,
  categoryName,
  setCategoryName,
  categoryColor,
  setCategoryColor,
  categoryPalette,
  neonColors,
  editingCategoryId,
  onSubmit,
  onDelete,
  onClose,
}: CategoryModalProps) {
  return (
    <form className="modal-form" onSubmit={onSubmit}>
      <label>{t("form.categoryName")}<input autoFocus value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder={t("form.categoryNamePh")} /></label>
      <div className="color-picker-label">{t("form.pickColor")}</div>
      <div className="color-picker">{categoryPalette.map((color, index) => <button type="button" aria-label={t("form.pickColorAria", { color })} aria-pressed={categoryColor === color} className={`color-choice neon-choice ${categoryColor === color ? "color-selected" : ""}`} style={{
        backgroundColor: neonColors[index],
        borderColor: "#0a0908",
        boxShadow: categoryColor === color
          ? `0 0 0 2px rgba(255, 255, 255, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.5)`
          : `0 0 0 1px rgba(255, 255, 255, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.45)`,
      }} onClick={() => setCategoryColor(color)} key={color} />)}</div>
      <div className="modal-actions">{editingCategoryId && <button type="button" className="button secondary danger" onClick={onDelete}>{t("form.deleteCategory")}</button>}<button type="button" className="button secondary" onClick={onClose}>取消</button><button type="submit" className="button primary">儲存類別</button></div>
    </form>
  );
}
