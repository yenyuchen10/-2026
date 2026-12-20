"use client";

import type { GroupInfo } from "@/lib/schedules/types";
import type { TranslationKey } from "@/lib/i18n";
import type { House } from "@/lib/theme";

type GroupMembersPanelProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  activeGroup: GroupInfo;
  memberNeonColors: Record<string, string>;
  currentUserId: string;
  shareBusy: boolean;
  toggleBusySharing: () => Promise<void>;
  memberPalette: string[];
  MEMBER_NEON_PALETTES: Record<House, string[]>;
  house: House;
  memberColors: Record<string, string>;
  chooseMyColor: (color: string) => Promise<void>;
};

export function GroupMembersPanel({
  t,
  activeGroup,
  memberNeonColors,
  currentUserId,
  shareBusy,
  toggleBusySharing,
  memberPalette,
  MEMBER_NEON_PALETTES,
  house,
  memberColors,
  chooseMyColor,
}: GroupMembersPanelProps) {
  return (
    <section aria-label={t("members.label")} className="group-members">
      <strong>{t("members.label")} <span>{activeGroup.members.length}</span></strong>
      <div className="member-list">
        {activeGroup.members.map((member) => (
          <span className="member-chip" key={`${activeGroup.id}-${member.id}`}>
            <span className="member-avatar" style={{ background: memberNeonColors[member.id], color: "#0a0908", boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.5), 0 2px 6px rgba(0, 0, 0, 0.35)", fontWeight: 700 }}>{member.name.slice(0, 1)}</span>
            {member.name}{member.id === currentUserId ? t("members.me") : ""}
          </span>
        ))}
      </div>
      <div
        aria-label={t("members.shareAria")}
        style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto", fontSize: 11 }}
      >
        <span>{t("members.share")}</span>
        <button
          type="button"
          aria-pressed={shareBusy}
          onClick={() => void toggleBusySharing()}
          className={`color-choice ${shareBusy ? "color-selected" : ""}`}
          style={{
            borderRadius: 18,
            padding: "4px 10px",
            width: "auto",
            minWidth: 58,
            height: 28,
            background: shareBusy ? "var(--group-share-active, #6c9b83)" : "var(--group-share-inactive, #e5e7eb)",
            color: shareBusy ? "var(--group-share-active-color, #fff)" : "var(--group-share-inactive-color, #555)",
            border: "none",
            cursor: "pointer",
            fontSize: 11,
          }}
        >
          {shareBusy ? t("members.on") : t("members.off")}
        </button>
      </div>
      <div aria-label={t("members.myColor")} style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <span style={{ fontSize: 10 }}>{t("members.myColor")}</span>
        {memberPalette.map((color, index) => {
          const neon = MEMBER_NEON_PALETTES[house][index % MEMBER_NEON_PALETTES[house].length];
          const selected = memberColors[currentUserId] === color;
          return <button type="button" key={color} aria-label={t("members.myColorAria", { color })} aria-pressed={selected} className={`color-choice ${selected ? "color-selected" : ""}`} style={{ backgroundColor: neon, borderColor: "#0a0908", width: 20, height: 20, boxShadow: selected ? `0 0 0 2px rgba(255, 255, 255, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.5)` : `0 0 0 1px rgba(255, 255, 255, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.45)` }} onClick={() => chooseMyColor(color)} />;
        })}
      </div>
    </section>
  );
}
