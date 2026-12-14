# 冠云專案：8 個單元測試檔

## 測試檔案
1. `calendar.test.ts`：週／月曆日期產生、日期切換與月底邊界。
2. `schedules.test.ts`：行程時間驗證、衝突判斷、自訂分類、多人共同空檔與行程隱私。
3. `groups.test.ts`：小組名稱空值、長度限制與前後空白處理。
4. `study-plan.test.ts`：讀書計畫建立、時段安排與失敗情境。
5. `ai-scheduling.test.ts`：自然語言排程解析與可用時段提案。
6. `ai-butler-mcp.test.ts`：AI 管家、MCP 工具整合、考試倒數與 Persona。
7. `mcp.test.ts`：MCP Server／Client、工具列舉與工具呼叫。
8. `external-mcp.test.ts`：外部 MCP URL、SSE 事件與 Gemini 工具處理。

## 執行方式
在專案根目錄執行：

```bash
npm install
npm run test:unit
```

## 執行結果說明
本次已整理為 8 個測試檔。嘗試在目前執行環境啟動 Vitest 時，因專案壓縮檔內的 `node_modules` 缺少 Rolldown 對應的原生選用套件（`@rolldown/binding-wasm32-wasi`），測試執行器無法啟動，因此目前不能宣稱測試已通過。請在本機執行 `npm install` 後再執行 `npm run test:unit`。
