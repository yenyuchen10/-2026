"use client";

import { useState, type FormEvent } from "react";
import type {
  ExternalMcpServerConfig,
  ExternalMcpServerState,
  McpToolDefinition,
  McpTransportType,
} from "@/lib/mcp/types";
import { callExternalMcpViaProxy } from "@/lib/mcp/external";

type McpHubViewProps = {
  servers: ExternalMcpServerConfig[];
  serverStates: Record<string, ExternalMcpServerState>;
  builtinTools: McpToolDefinition[];
  storageMode: "supabase" | "local";
  onUpsertServer: (server: ExternalMcpServerConfig) => Promise<void>;
  onDeleteServer: (serverId: string) => Promise<void>;
  onTestServer: (server: ExternalMcpServerConfig) => Promise<void>;
  onTryPrompt?: (prompt: string) => void;
  onShowToast: (message: string) => void;
};

function parseHeadersText(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx > 0) {
      const k = trimmed.slice(0, colonIdx).trim();
      const v = trimmed.slice(colonIdx + 1).trim();
      if (k) result[k] = v;
    }
  }
  return result;
}

function formatHeadersText(headers?: Record<string, string>): string {
  if (!headers) return "";
  return Object.entries(headers)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
}

export function McpHubView({
  servers,
  serverStates,
  builtinTools,
  storageMode,
  onUpsertServer,
  onDeleteServer,
  onTestServer,
  onTryPrompt,
  onShowToast,
}: McpHubViewProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [transport, setTransport] = useState<McpTransportType>("http");
  const [headersText, setHeadersText] = useState("");
  const [requireConfirmation, setRequireConfirmation] = useState(false);
  const [expandedServerId, setExpandedServerId] = useState<string | null>(null);
  const [toolTestOutput, setToolTestOutput] = useState<Record<string, string>>({});
  const [toolTestArgs, setToolTestArgs] = useState<Record<string, string>>({});
  const [runningToolKey, setRunningToolKey] = useState<string | null>(null);

  const connectedCount = servers.filter((s) => s.enabled && serverStates[s.id]?.status === "connected").length;
  const externalToolCount = servers.reduce((sum, s) => {
    if (!s.enabled) return sum;
    return sum + (serverStates[s.id]?.tools.length ?? 0);
  }, 0);

  function openNewForm() {
    setEditingId(null);
    setName("");
    setUrl("");
    setTransport("http");
    setHeadersText("");
    setRequireConfirmation(false);
    setFormOpen(true);
  }

  async function handleQuickAddDemoServer() {
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    const demoUrl = `${origin}/api/mcp/demo`;
    const existing = servers.find((s) => s.url === demoUrl);
    if (existing) {
      await onTestServer(existing);
      setExpandedServerId(existing.id);
      onShowToast("已重新連線示範 MCP Server");
      return;
    }

    const nowIso = new Date().toISOString();
    const demoConfig: ExternalMcpServerConfig = {
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `demo-mcp-${Date.now()}`,
      name: "示範工具箱（Demo MCP）",
      url: demoUrl,
      transport: "http",
      headers: {},
      enabled: true,
      requireConfirmation: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await onUpsertServer(demoConfig);
    await onTestServer(demoConfig);
    setExpandedServerId(demoConfig.id);
  }

  function openEditForm(server: ExternalMcpServerConfig) {
    setEditingId(server.id);
    setName(server.name);
    setUrl(server.url);
    setTransport(server.transport);
    setHeadersText(formatHeadersText(server.headers));
    setRequireConfirmation(server.requireConfirmation);
    setFormOpen(true);
  }

  async function handleSaveServer(event: FormEvent) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();
    if (!trimmedName) {
      onShowToast("請輸入 MCP Server 名稱");
      return;
    }
    if (!trimmedUrl) {
      onShowToast("請輸入 MCP Server URL");
      return;
    }

    const nowIso = new Date().toISOString();
    const existing = editingId ? servers.find((s) => s.id === editingId) : undefined;
    const config: ExternalMcpServerConfig = {
      id: existing?.id ?? (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `mcp-${Date.now()}`),
      name: trimmedName,
      url: trimmedUrl,
      transport,
      headers: parseHeadersText(headersText),
      enabled: existing?.enabled ?? true,
      requireConfirmation,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    await onUpsertServer(config);
    setFormOpen(false);
    await onTestServer(config);
  }

  async function handleRunExternalTool(server: ExternalMcpServerConfig, tool: McpToolDefinition) {
    const key = `${server.id}:${tool.name}`;
    setRunningToolKey(key);
    try {
      const rawArgs = toolTestArgs[key]?.trim();
      const parsedArgs = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {};
      const out = await callExternalMcpViaProxy({
        action: "callTool",
        server,
        toolName: tool.name,
        arguments: parsedArgs,
      });
      const text = out.result?.content.map((c) => c.text).join("\n") || JSON.stringify(out.result, null, 2);
      setToolTestOutput((prev) => ({ ...prev, [key]: `(${out.durationMs}ms) ${text}` }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "呼叫失敗";
      setToolTestOutput((prev) => ({ ...prev, [key]: `錯誤：${msg}` }));
    } finally {
      setRunningToolKey(null);
    }
  }

  return (
    <div className="mcp-hub">
      <div className="mcp-hub-stats">
        <div className="mcp-stat-card">
          <span className="mcp-stat-label">已連線外部伺服器</span>
          <strong className="mcp-stat-value">{connectedCount} / {servers.length}</strong>
        </div>
        <div className="mcp-stat-card">
          <span className="mcp-stat-label">AI 管家可用工具</span>
          <strong className="mcp-stat-value">{builtinTools.length + externalToolCount}</strong>
        </div>
        <div className="mcp-stat-card">
          <span className="mcp-stat-label">設定儲存模式</span>
          <strong className="mcp-stat-value">{storageMode === "supabase" ? "Supabase 同步" : "本機儲存"}</strong>
        </div>
      </div>

      <section className="mcp-section-card" style={{ borderColor: "#cde8d7", background: "#f6fcf8" }}>
        <div className="mcp-section-head" style={{ marginBottom: 10 }}>
          <div>
            <h3 style={{ color: "#276944" }}>✓ MCP 已自動連線，免設定即可直接使用</h3>
            <p>
              MCP 是讓右側「AI 管家」自動呼叫各種工具的橋樑。系統已自動連上
              <strong> {builtinTools.length} 個內建排程工具</strong>
              {externalToolCount > 0 ? <> 與 <strong>{externalToolCount} 個外部擴充工具</strong></> : ""}
              ，你不需要填任何網址或 API Key，直接點下方按鈕或在右側聊天框輸入即可體驗：
            </p>
          </div>
        </div>
        {onTryPrompt && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="button secondary"
              onClick={() => onTryPrompt("我 12/18 要考作業系統，總共有 8 章，幫我安排讀書計畫。")}
            >
              📅 安排 12/18 作業系統讀書計畫（內建 MCP）
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => onTryPrompt("幫我查一下台北天氣適合外出嗎？")}
            >
              🌤️ 查詢台北天氣建議（外部 MCP）
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => onTryPrompt("幫我拆解作業系統期末報告的步驟")}
            >
              🧩 拆解作業系統期末報告（外部 MCP）
            </button>
          </div>
        )}
      </section>

      <section className="mcp-section-card">
        <div className="mcp-section-head">
          <div>
            <h3>外部 MCP Server</h3>
            <p>支援遠端 Streamable HTTP 與 SSE 傳輸協定，透過後端 API 代理連線以避免瀏覽器 CORS 限制。</p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="button secondary" onClick={() => void handleQuickAddDemoServer()}>
              ⚡ 一鍵加入示範 MCP
            </button>
            <button type="button" className="button primary" onClick={openNewForm}>
              ＋ 新增 MCP Server
            </button>
          </div>
        </div>

        {formOpen && (
          <form className="mcp-form-card" onSubmit={handleSaveServer}>
            <div className="mcp-form-grid">
              <label>
                伺服器名稱
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：Notion MCP / Weather MCP"
                  required
                />
              </label>
              <label>
                傳輸協定
                <select value={transport} onChange={(e) => setTransport(e.target.value as McpTransportType)}>
                  <option value="http">Streamable HTTP (POST)</option>
                  <option value="sse">SSE (GET + POST)</option>
                </select>
              </label>
            </div>
            <label>
              伺服器端點 URL
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/mcp"
                required
              />
            </label>
            <label>
              自訂 HTTP Headers（選填，每行一組 Key: Value）
              <textarea
                rows={2}
                value={headersText}
                onChange={(e) => setHeadersText(e.target.value)}
                placeholder="Authorization: Bearer your-token"
              />
            </label>
            <label className="mcp-checkbox-row">
              <input
                type="checkbox"
                checked={requireConfirmation}
                onChange={(e) => setRequireConfirmation(e.target.checked)}
              />
              <span>執行前需經使用者確認（開啟後，AI 呼叫此伺服器的工具前會跳出確認卡片）</span>
            </label>
            <div className="mcp-form-actions">
              <button type="button" className="button secondary" onClick={() => setFormOpen(false)}>
                取消
              </button>
              <button type="submit" className="button primary">
                {editingId ? "更新並測試連線" : "建立並測試連線"}
              </button>
            </div>
          </form>
        )}

        {servers.length === 0 ? (
          <div className="mcp-empty-state">
            尚未新增任何外部 MCP Server。點擊右上角「＋ 新增 MCP Server」即可接入遠端工具。
          </div>
        ) : (
          <div className="mcp-server-list">
            {servers.map((server) => {
              const state = serverStates[server.id];
              const status = state?.status ?? "idle";
              const tools = state?.tools ?? [];
              const expanded = expandedServerId === server.id;

              return (
                <div className="mcp-server-card" key={server.id}>
                  <div className="mcp-server-top">
                    <div className="mcp-server-info">
                      <div className="mcp-server-title-row">
                        <strong>{server.name}</strong>
                        <span className={`mcp-conn-pill is-${status}`}>
                          {status === "connected"
                            ? "已連線"
                            : status === "connecting"
                              ? "連線中"
                              : status === "error"
                                ? "連線失敗"
                                : "未測試"}
                        </span>
                        <span className="mcp-proto-tag">{server.transport.toUpperCase()}</span>
                        {server.requireConfirmation && <span className="mcp-proto-tag">需確認</span>}
                      </div>
                      <div className="mcp-server-url">{server.url}</div>
                      {state?.errorMessage && <div className="mcp-server-error">{state.errorMessage}</div>}
                    </div>
                    <div className="mcp-server-actions">
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() => onUpsertServer({ ...server, enabled: !server.enabled, updatedAt: new Date().toISOString() })}
                      >
                        {server.enabled ? "已啟用" : "已停用"}
                      </button>
                      <button type="button" className="button secondary" onClick={() => onTestServer(server)}>
                        測試連線
                      </button>
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() => setExpandedServerId(expanded ? null : server.id)}
                      >
                        工具 ({tools.length})
                      </button>
                      <button type="button" className="button secondary" onClick={() => openEditForm(server)}>
                        編輯
                      </button>
                      <button
                        type="button"
                        className="button secondary danger"
                        onClick={() => onDeleteServer(server.id)}
                      >
                        刪除
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="mcp-tools-drawer">
                      {tools.length === 0 ? (
                        <p className="mcp-empty-inline">目前尚未載入工具，請先點擊「測試連線」。</p>
                      ) : (
                        tools.map((tool) => {
                          const tKey = `${server.id}:${tool.name}`;
                          return (
                            <div className="mcp-tool-row" key={tKey}>
                              <div className="mcp-tool-meta">
                                <code>{tool.name}</code>
                                <p>{tool.description || "無說明"}</p>
                              </div>
                              <div className="mcp-tool-tester">
                                <input
                                  value={toolTestArgs[tKey] ?? ""}
                                  onChange={(e) => setToolTestArgs((prev) => ({ ...prev, [tKey]: e.target.value }))}
                                  placeholder='JSON 參數，例如 {"query":"test"}'
                                />
                                <button
                                  type="button"
                                  className="button secondary"
                                  disabled={runningToolKey === tKey}
                                  onClick={() => handleRunExternalTool(server, tool)}
                                >
                                  {runningToolKey === tKey ? "執行中…" : "測試執行"}
                                </button>
                              </div>
                              {toolTestOutput[tKey] && (
                                <pre className="mcp-tool-output">{toolTestOutput[tKey]}</pre>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="mcp-section-card">
        <div className="mcp-section-head">
          <div>
            <h3>內建日日排程 MCP Server（riri-schedule-mcp）</h3>
            <p>共 {builtinTools.length} 個內建工具，隨時供 AI 管家進行排程、讀書計畫倒數、空檔查詢與進度分析。</p>
          </div>
        </div>
        <div className="mcp-builtin-grid">
          {builtinTools.map((tool) => (
            <div className="mcp-builtin-item" key={tool.name}>
              <code>{tool.name}</code>
              <p>{tool.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
