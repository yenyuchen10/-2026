"use client";

import { Icon } from "@/components/common/icon";
import { LogoutButton } from "@/components/common/logout-button";
import { ThemeToggle } from "@/components/common/theme-toggle";
import type { Lang, TranslationKey } from "@/lib/i18n";
import type { AssistantScope } from "@/lib/schedules/types";

type AppTopbarProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  lang: Lang;
  setLang: (next: Lang) => void;
  mode: AssistantScope;
  activeGroupName: string;
  userName: string;
};

export function AppTopbar({ t, lang, setLang, mode, activeGroupName, userName }: AppTopbarProps) {
  return (
    <header className="topbar">
      <div className="breadcrumb"><span>{t("workspace")}</span><Icon name="chevron" size={14} /><strong>{mode === "group" ? activeGroupName : t("nav.personal")}</strong></div>
      <div className="topbar-actions">
        <ThemeToggle />
        <div className="lang-switch" role="group" aria-label={t("lang.switch")}>
          <button type="button" lang="zh-Hant" aria-pressed={lang === "zh"} className={lang === "zh" ? "is-selected" : ""} onClick={() => setLang("zh")}>中文</button>
          <button type="button" lang="en" aria-pressed={lang === "en"} className={lang === "en" ? "is-selected" : ""} onClick={() => setLang("en")}>EN</button>
        </div>
        <span className="demo-badge"><span />{t("topbar.demo")}</span>
        <button className="icon-button top-icon" aria-label={t("topbar.search")}><Icon name="search" /></button>
        <button className="icon-button top-icon notification-button" aria-label={t("topbar.notifications")}><Icon name="bell" /><i /></button>
        <span className="top-divider" />
        <button className="profile-avatar top-avatar" aria-label={t("topbar.profile")}>{userName.slice(0, 1)}</button>
        <LogoutButton />
      </div>
    </header>
  );
}
