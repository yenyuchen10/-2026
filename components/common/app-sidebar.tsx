"use client";

import type { Dispatch, SetStateAction } from "react";
import { Icon } from "@/components/common/icon";
import type { TranslationKey } from "@/lib/i18n";
import type { AssistantScope, Category, GroupInfo, ScheduleItem } from "@/lib/schedules/types";

type AppSidebarProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  mode: AssistantScope;
  groups: GroupInfo[];
  activeGroupId: string;
  setActiveGroupId: Dispatch<SetStateAction<string>>;
  categories: Category[];
  visibleCategories: string[];
  calendarItems: ScheduleItem[];
  neonColors: string[];
  neonSlotForCategory: (category: Category | undefined, fallbackName: string) => number;
  catLabel: (name: string) => string;
  toggleCategory: (name: string) => void;
  openCategoryModal: (category?: Category) => void;
  setModal: (modal: "group" | "join") => void;
  switchMode: (nextMode: AssistantScope) => void;
  userName: string;
};

export function AppSidebar({
  t,
  mode,
  groups,
  activeGroupId,
  setActiveGroupId,
  categories,
  visibleCategories,
  calendarItems,
  neonColors,
  neonSlotForCategory,
  catLabel,
  toggleCategory,
  openCategoryModal,
  setModal,
  switchMode,
  userName,
}: AppSidebarProps) {
  return (
    <aside className="sidebar">
      <a className="brand" href="#" aria-label={t("brand.home")}>
        <span className="brand-mark"><Icon name="door" size={20} /></span>
        <span className="brand-text">
          <span className="brand-name"><em>Room of</em>Requirement</span>
          <small className="brand-sub">{t("brand.sub")}</small>
        </span>
      </a>
      <div className="workspace-label">{t("workspace")}</div>
      <nav className="main-nav" aria-label={t("nav.main")}>
        <button className={`nav-item ${mode === "personal" ? "selected" : ""}`} onClick={() => switchMode("personal")}>
          <Icon name="calendar" /><span>{t("nav.personal")}</span>
        </button>
        <button className={`nav-item ${mode === "group" ? "selected" : ""}`} onClick={() => switchMode("group")}>
          <Icon name="users" /><span>{t("nav.group")}</span><span className="nav-count">{groups.length}</span>
        </button>
      </nav>

      {mode === "personal" ? (
        <section className="side-section">
          <div className="section-heading">
            <span>{t("side.myCategories")}</span>
            <button className="icon-button subtle" onClick={() => openCategoryModal()} aria-label={t("side.addCategory")}><Icon name="plus" size={16} /></button>
          </div>
          <div className="category-list">
            {categories.map((category) => (
              <div key={category.id} style={{ display: "flex", alignItems: "center" }}>
                <label className="category-option" style={{ flex: 1 }}>
                  <input type="checkbox" checked={visibleCategories.includes(category.name)} onChange={() => toggleCategory(category.name)} />
                  <span className="category-dot" style={{ backgroundColor: neonColors[neonSlotForCategory(category, category.name) - 1] }} />
                  <span>{catLabel(category.name)}</span>
                  <span className="category-total">{calendarItems.filter((item) => item.category === category.name).length}</span>
                </label>
                <button type="button" className="icon-button subtle" onClick={() => openCategoryModal(category)} aria-label={t("side.editCategory", { name: catLabel(category.name) })} title={t("side.editCategoryHint")}><Icon name="dots" size={15} /></button>
              </div>
            ))}
          </div>
          <button className="add-category" onClick={() => openCategoryModal()}><Icon name="plus" size={15} />{t("side.addCategory")}</button>
        </section>
      ) : (
        <section className="side-section">
          <div className="section-heading"><span>{t("side.myGroups")}</span><button className="icon-button subtle" onClick={() => setModal("group")} aria-label={t("side.createGroup")}><Icon name="plus" size={16} /></button></div>
          <div className="group-list">
            {groups.length === 0 && <p className="group-empty-hint">{t("side.noGroups")}</p>}
            {groups.map((group, index) => (
              <button key={group.id} className={`group-option ${activeGroupId === group.id ? "active" : ""}`} onClick={() => setActiveGroupId(group.id)}>
                <span className={`group-avatar avatar-${index % 3}`}>{group.name.slice(0, 1)}</span><span>{group.name}</span>
                {activeGroupId === group.id && <span className="group-current-dot" />}
              </button>
            ))}
            <button className="add-category" onClick={() => setModal("group")}><Icon name="plus" size={15} />{t("side.createGroup")}</button>
            <button className="add-category" onClick={() => setModal("join")}><Icon name="users" size={15} />{t("side.joinByLink")}</button>
          </div>
        </section>
      )}

      <div className="sidebar-spacer" />
      <div className="sidebar-tip">
        <span className="tip-icon"><Icon name="sparkles" size={17} /></span>
        <p>{t("side.tip")}</p>
      </div>
      <button className="profile-button">
        <span className="profile-avatar">{userName.slice(0, 1)}</span>
        <span className="profile-copy"><strong>{userName}</strong><small>{t("side.role")}</small></span>
        <Icon name="dots" size={18} />
      </button>
    </aside>
  );
}
