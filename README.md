# 萬應室｜Room of Requirement

萬應室是一套以個人行事曆為核心，結合小組共享排程與 AI 管家功能的 Web 應用程式。使用者可以管理個人行程與類別、建立小組、查看成員忙碌狀態，並透過 AI 管家產生待確認的排程提案。

> 本 README 依目前 repository 的程式碼撰寫。部分 MCP／Gemini 擴充模組已存在，但不代表已全部串接到主畫面；資料庫核心 schema 也需要先在 Supabase 專案中準備完成。

## 功能一覽

### 個人行事曆

- 支援週曆與月曆切換、日期前後導覽及回到今天。
- 可新增、編輯、刪除個人行程。
- 預設類別為「學習」、「工作」與「娛樂」，也可以新增、修改或刪除自訂類別。
- 可依類別篩選行程。
- 儲存前檢查標題、時間順序、過去時間與行程重疊；首尾相接不視為衝突。

### 小組模式

- 建立、重新命名、刪除小組，或透過邀請連結加入。
- 在小組行事曆新增共享行程。
- 調整自己的小組成員顏色，並選擇是否分享忙碌時間。
- 小組檢視會將個人行程顯示為「忙碌中」；可在個人行事曆隱藏小組共享行程，而不刪除共享資料。
- 以目前週曆日期顯示共同空檔矩陣。
- 成員忙碌狀態會定期更新（每 30 秒及重新回到瀏覽器視窗時），不是即時推播。

### AI 管家與讀書計畫

- 透過自然語言建立一筆或多筆排程提案。
- 查詢個人或小組共同空檔、目前日期與既有行程。
- 搜尋符合描述的刪除候選；使用者選擇後才會刪除或隱藏。
- 提案可先預覽、調整或取消；按下確認後才寫入行事曆。
- 支援考試倒數讀書計畫，依考試日期、章節／主題與每次複習時長安排複習時段。
- 可建立多組 AI 管家人設，調整名稱、語氣、口頭禪與嚴格程度。

### 介面偏好

- 中文／英文切換。
- 四種色彩主題：淺粉、淺藍、深粉、深藍。

## 技術架構

- Next.js 16 App Router、React 19、TypeScript
- Tailwind CSS 4 與自訂 CSS 設計系統
- Supabase Auth、PostgreSQL 與 Browser Client
- 專案自建 MCP Server／Client、JSON-RPC 2.0
- Gemini 2.5 Flash Function Calling API（獨立 API 流程）
- Vitest、Playwright、ESLint

更多模組責任、資料流程、API 與安全限制請參考 [ARCHITECTURE.md](./ARCHITECTURE.md)。使用者情境與驗收條件請參考 [User Story.md](./User%20Story.md)。

## 開始使用

### 1. 環境需求

請先準備 Node.js、npm，以及可使用的 Supabase 專案。

### 2. 安裝依賴

```bash
npm install
```

### 3. 設定環境變數

在專案根目錄建立 `.env.local`：

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://你的專案.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=你的_supabase_publishable_key
```

如需使用獨立的 Gemini API（`POST /api/ai/butler`），再設定：

```dotenv
GEMINI_API_KEY=你的_Gemini_API_Key
```

說明：

- `NEXT_PUBLIC_SUPABASE_URL` 與 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` 未設定時，`lib/supabase/config.ts` 會使用程式內的預設 Supabase 專案設定。正式環境建議明確設定自己的環境變數。
- Supabase publishable key 可供前端使用；**不可**將 service-role／secret key 放進 `NEXT_PUBLIC_` 變數。
- `GEMINI_API_KEY` 只供 `app/api/ai/butler/route.ts` 使用。現行主畫面的 AI 管家走本機內建 MCP 與規則式排程流程，不會因為設定此 Key 就自動切換到 Gemini API。

### 4. 準備 Supabase 資料庫

目前主畫面會使用下列資料表／View：

- `categories`
- `events`
- `groups`
- `group_members`
- `app_group_events`
- `app_member_colors`

並會呼叫下列 RPC：

- `join_group_by_invite`
- `get_my_groups`
- `get_group_invite`
- `app_group_busy`
- `get_my_group_busy_sharing`
- `set_my_group_busy_sharing`
- `app_remove_group`

**請先確認這些資料表、View、RPC 及其 RLS policies 已在你的 Supabase 專案中建立。** 本 repository 沒有附上這些核心項目的完整初始化 SQL，因此僅靠 `npm install` 無法建立完整的資料庫環境。

專案內附的 migration：

```text
supabase/migrations/20261210_mcp_servers.sql
```

此 migration 僅負責建立 `mcp_servers` 外部 MCP 設定資料表與對應 RLS，不會建立上面列出的行程及小組資料結構。

若 Supabase Auth 啟用了 Email Confirmation，使用者註冊後需依 Supabase 設定完成 Email 驗證，才能正常登入。

### 5. 啟動開發伺服器

```bash
npm run dev
```

開啟終端機顯示的本機網址，預設為 [http://localhost:3000](http://localhost:3000)。

## 常用指令

| 指令 | 用途 |
|---|---|
| `npm run dev` | 啟動 Next.js 開發伺服器。 |
| `npm run build` | 建置正式版本。 |
| `npm run start` | 啟動已建置的正式版本。 |
| `npm run lint` | 執行 ESLint。 |
| `npm run test:unit` | 執行 Vitest 單元測試。 |
| `npm run test:e2e` | 執行 Playwright E2E 測試。 |

Playwright 會使用 `http://127.0.0.1:3100`，並依 `playwright.config.ts` 自動啟動開發伺服器。

## 專案主要目錄

```text
app/                    頁面、登入／註冊與 API Route Handlers
components/             共用 UI 與小組／MCP 功能元件
lib/                    排程、行事曆、AI、人設、Supabase 與 MCP 邏輯
supabase/migrations/    目前專案附帶的資料庫 migration
tests/unit/             Vitest 單元測試
tests/e2e/              Playwright 端對端測試
proxy.ts                頁面登入 Session 檢查
```

## 目前已知限制

1. **核心資料庫 SQL 未完整附上：** 行程與小組功能依賴既有 Supabase tables／RPC；新建 Supabase 專案時需自行準備 schema 與 RLS。
2. **API 不會自動受到頁面登入保護：** `proxy.ts` 排除 `/api`，目前 API Route Handlers 沒有統一的 Session／權限驗證。正式公開前應補上伺服器端認證與授權。
3. **小組忙碌狀態不是 Realtime：** 前端每 30 秒及視窗 focus 時重新讀取。
4. **AI 主流程目前不是 Gemini：** 主畫面使用規則式意圖解析及內建 MCP 工具；Gemini 2.5 Flash API 是獨立路徑，尚未接入主畫面。
5. **外部 MCP 管理 UI 尚未掛載：** `McpHubView`、外部 MCP 傳輸與代理 API 已存在，但目前主畫面沒有引入此元件。
6. **示範 MCP 的天氣資料不是即時資料：** `/api/mcp/demo` 使用寫在程式內的城市文字預設值。
7. **部分偏好只存在瀏覽器：** AI 對話、人設、隱藏行程、讀書鎖定標記、主題與語言等資料目前不會自動跨裝置同步。
8. **讀書進度介面尚未完整：** MCP 工具具備進度計算能力，但主畫面目前沒有複習完成勾選流程，也沒有提供完整的完成進度資料。
9. **主畫面行事曆沒有拖曳改期：** 編輯行程目前透過點選行程卡片與表單完成。
10. **登入方式以 Email／密碼為主：** Google OAuth、忘記密碼等完整帳號流程目前未實作。

## 相關文件

- [ARCHITECTURE.md](./ARCHITECTURE.md)：系統架構、資料流、API、MCP 與安全注意事項。
- [User Story.md](./User%20Story.md)：依目前實作整理的使用者故事與驗收條件。
- [SUPABASE_FRONTEND_SETUP.md](./SUPABASE_FRONTEND_SETUP.md)：專案原有 Supabase 前端串接備忘；其中部分狀態敘述較早，實際功能請以目前程式碼及本 README 為準。
