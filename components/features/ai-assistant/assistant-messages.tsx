"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/common/icon";
import { McpExecutionCardList } from "@/components/features/ai-assistant/mcp-tool-cards";
import type { McpExecutionRecord } from "@/lib/mcp/types";
import type { TranslationKey } from "@/lib/i18n";
import type { AiPersona } from "@/lib/ai-persona";

type AssistantMessagesProps = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  userName: string;
  persona: AiPersona;
  dateLabel: (date: Date) => string;
  weekdayLabel: (date: Date) => string;
  parseDateKey: (key: string) => Date;
  todayKey: string;
  periodGuide: string;
  mcpRecords: McpExecutionRecord[];
  mcpTraceOpen: boolean;
  onToggleMcpTrace: () => void;
  messages: string[];
  children: ReactNode;
};

export function AssistantMessages({
  t,
  userName,
  persona,
  dateLabel,
  weekdayLabel,
  parseDateKey,
  todayKey,
  periodGuide,
  mcpRecords,
  mcpTraceOpen,
  onToggleMcpTrace,
  messages,
  children,
}: AssistantMessagesProps) {
  return (
    <div className="assistant-content">
      <div className="assistant-welcome">
        <div className="welcome-sparkle"><Icon name="sparkles" size={21} /></div>
        <h2>{t("ai.greet", { name: userName })}<br />{t("ai.intro", { persona: persona.name })}</h2>
        <p><strong>{t("x.todayLabel")}</strong>{t("x.todayLine", { date: dateLabel(parseDateKey(todayKey)), wd: weekdayLabel(parseDateKey(todayKey)) })}</p>
        <p>{t("ai.welcomeBody")}</p>
        <p><strong>{t("ai.periodTitle")}</strong>{periodGuide}{t("ai.periodTail")}</p>
      </div>
      <McpExecutionCardList
        records={mcpRecords}
        open={mcpTraceOpen}
        onToggle={onToggleMcpTrace}
      />
      {messages.map((message, index) => (
        <div className={index % 2 === 0 ? "chat-user" : "chat-assistant"} key={`${index}-${message}`}>
          {message.split("\n").map((line, lineIndex) => (
            <div key={lineIndex}>{line || "\u00A0"}</div>
          ))}
        </div>
      ))}
      {children}
    </div>
  );
}
