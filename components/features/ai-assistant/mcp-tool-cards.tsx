"use client";

import type { PendingToolConfirmation } from "@/lib/ai-gemini";
import type { McpExecutionRecord } from "@/lib/mcp/types";

export function McpStatusBadge({
  connectedCount,
  totalToolCount,
  onOpenHub,
}: {
  connectedCount: number;
  totalToolCount: number;
  onOpenHub: () => void;
}) {
  return (
    <div className="mcp-status-strip">
      <button type="button" className="mcp-status-pill" onClick={onOpenHub} title="前往 MCP 工具中心">
        <span className={`mcp-dot ${connectedCount > 0 ? "is-online" : ""}`} />
        <span>
          MCP {totalToolCount} 工具
          {connectedCount > 0 ? `（${connectedCount} 外部）` : ""}
        </span>
      </button>
      <span className="llm-mode-badge">純 MCP 引擎</span>
    </div>
  );
}

export function McpExecutionCardList({
  records,
  open,
  onToggle,
}: {
  records: McpExecutionRecord[];
  open: boolean;
  onToggle: () => void;
}) {
  if (records.length === 0) return null;

  return (
    <div className="mcp-trace-card">
      <button type="button" className="mcp-trace-toggle" onClick={onToggle}>
        <span>MCP 工具執行紀錄（{records.length}）</span>
        <span>{open ? "收合" : "展開"}</span>
      </button>
      {open && (
        <div className="mcp-trace-list">
          {records.slice(0, 5).map((record) => (
            <div className={`mcp-trace-item ${record.isError ? "is-error" : ""}`} key={record.id}>
              <div className="mcp-trace-head">
                <div className="mcp-trace-title-group">
                  <code>{record.toolName}</code>
                  <span className={`mcp-source-tag ${record.source === "external" ? "is-external" : ""}`}>
                    {record.source === "external" ? record.serverName ?? "外部" : "內建"}
                  </span>
                </div>
                <span className={`mcp-result-tag ${record.isError ? "is-error" : "is-ok"}`}>
                  {record.isError ? "錯誤" : "成功"}・{record.durationMs}ms
                </span>
              </div>
              <div className="mcp-trace-meta">參數：{JSON.stringify(record.arguments)}</div>
              <div className="mcp-trace-meta">結果：{record.result.content[0]?.text ?? ""}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function McpConfirmationCard({
  confirmations,
  busy,
  onResolve,
}: {
  confirmations: PendingToolConfirmation[];
  busy: boolean;
  onResolve: (approved: boolean) => void;
}) {
  if (confirmations.length === 0) return null;

  return (
    <div className="proposal-card mcp-confirm-card">
      <div className="proposal-heading">
        <span>外部 MCP 工具執行確認</span>
      </div>
      <p className="proposal-note">以下工具來自已開啟「執行前需確認」的外部伺服器，請確認是否允許執行：</p>
      {confirmations.map((item) => (
        <div className="mcp-confirm-item" key={item.id}>
          <div className="mcp-confirm-head">
            <strong>{item.serverName}</strong>
            <code>{item.toolName}</code>
          </div>
          <pre className="mcp-confirm-args">{JSON.stringify(item.arguments, null, 2)}</pre>
        </div>
      ))}
      <div className="proposal-actions">
        <button type="button" className="proposal-cancel" disabled={busy} onClick={() => onResolve(false)}>
          拒絕
        </button>
        <button type="button" className="proposal-confirm" disabled={busy} onClick={() => onResolve(true)}>
          允許執行
        </button>
      </div>
    </div>
  );
}
