"use client";

import { categoryLabel, formatDateLabel, formatWeekdayLabel, useLanguage } from "@/lib/i18n";

export function useLocaleHelpers() {
  const { lang, t } = useLanguage();
  const dateLabel = (date: Date) => formatDateLabel(date, lang);
  const dateWithYearLabel = (date: Date) => lang === "en"
    ? `${dateLabel(date)}, ${date.getFullYear()}`
    : `${date.getFullYear()}年${dateLabel(date)}`;
  const weekdayLabel = (date: Date) => formatWeekdayLabel(date, lang);
  const catLabel = (name: string) => categoryLabel(name, lang);
  const titleOf = (item: { title: string; masked?: boolean }) => (
    item.masked ? t("cat.busy") : item.title.replace(/^[\s•·●▪◦🔒]+/u, "").trim()
  );

  return { dateLabel, dateWithYearLabel, weekdayLabel, catLabel, titleOf };
}
