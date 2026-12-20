# 萬應室｜系統架構說明（ARCHITECTURE.md）

> 本文件以目前專案程式碼為準，描述已存在的路由、模組、資料流與部署前提。未在程式碼中實作或未能由此 repository 驗證的功能，不視為已完成規格。

## 1. 系統概述

**萬應室（Room of Requirement）** 是以個人行事曆為核心，延伸小組行程共享與 AI 管家排程的 Next.js Web 應用程式。

目前系統由以下部分組成：

1. **身分驗證**：透過 Supabase Auth 提供 Email／密碼註冊、登入與登出。
2. **個人行事曆**：提供週曆、月曆、行程新增／編輯／刪除、類別管理與時間衝突檢查。
3. **小組協作**：建立及加入小組、共享小組行程、成員忙碌狀態遮罩、成員色彩與共同空檔檢視。
4. **AI 管家**：在主畫面透過本機程式中的 MCP Server 分析使用者意圖，呼叫排程工具並產生待確認提案。
5. **MCP 擴充層**：提供內建 MCP JSON-RPC 端點、示範 MCP Server、外部 MCP HTTP／SSE 呼叫模組，以及獨立的 Gemini Tool Calling API。
6. **使用者偏好**：提供中／英文切換、四種主題，以及可自訂的 AI 管家人設。

### 1.1 重要實作界線

| 項目 | 目前程式狀態 |
|---|---|
| 主畫面 AI 管家 | 使用 `runButlerWithMcp()`，在瀏覽器端透過 `InProcessMcpTransport` 呼叫內建 MCP 工具；排程解析主要由專案自己的規則式程式完成。 |
| Gemini AI API | `POST /api/ai/butler` 已存在，使用 Gemini 2.5 Flash 與 Function Calling；目前 `app/page.tsx` 沒有呼叫此端點。 |
| 外部 MCP | HTTP／SSE 傳輸、代理 API、設定儲存模組與 `McpHubView` 元件已存在；但 `McpHubView` 尚未掛載到目前主畫面，主畫面 AI 對話也未串接外部伺服器設定。 |
| 小組同步 | 小組行程存於 Supabase；成員忙碌狀態切換視窗焦點時及每 30 秒重新讀取，不是 Supabase Realtime 即時訂閱。 |
| 資料庫結構 | Repository 只有 `mcp_servers` migration；行程、小組與相關 RPC 的完整 schema／migration 未包含在本專案中。 |

## 2. 技術棧

| 類別 | 實際使用技術 | 用途 |
|---|---|---|
| Web 框架 | Next.js 16.4.6、App Router | 頁面路由與 Route Handler。 |
| UI | React 19.3.0 | 主畫面互動與 Client Components。 |
| 語言 | TypeScript 5 | 前端、領域邏輯與 API 型別。 |
| 樣式 | Tailwind CSS 4、`app/globals.css` | 全域樣式、CSS 變數、主題與頁面版型。 |
| 身分驗證／資料庫 | Supabase Auth、`@supabase/ssr`、`@supabase/supabase-js` | 使用瀏覽器端 Supabase Client 存取 Auth 與資料表。 |
| AI API | Gemini 2.5 Flash（直接呼叫 Google Generative Language API） | 提供獨立的伺服器端 Function Calling 流程。 |
| 工具協定 | 專案內自建 MCP Server／Client、JSON-RPC 2.0 | 內建排程工具的探索與呼叫。 |
| 單元測試 | Vitest 4.1 | 日期、排程、隱私、讀書計畫與 MCP 邏輯測試。 |
| E2E 測試 | Playwright 1.65 | 登入、行事曆、AI 提案及小組流程測試。 |
| 程式碼檢查 | ESLint 9、`eslint-config-next` | 靜態程式碼檢查。 |

### 2.1 未使用或尚未採用的技術

目前已採用 Zod，但僅用於 Route Handler 的輸入驗證；不是全專案資料驗證方案。API 共用工具集中於 `lib/api/`，Supabase Server Client 位於 `lib/supabase/server.ts`。

目前程式仍未使用或建立下列原架構文件曾提到的工具或層：

- 未使用 shadcn/ui 或 Radix UI 元件套件。
- 未使用 Vercel AI SDK；Gemini API 由 `fetch()` 直接呼叫。
- 主要資料操作仍由瀏覽器端 Supabase Client 執行；Server Client 僅供伺服器端使用。
- 未建立 `app/(dashboard)`、`components/ui`、`types/database.types.ts` 等原文件描述的目錄。

## 3. 專案目錄與模組責任

```text
.
├── app/
│   ├── (auth)/
│   │   ├── auth-form.tsx             # 共用註冊／登入表單
│   │   ├── login/page.tsx            # 登入頁
│   │   └── register/page.tsx         # 註冊頁
│   ├── api/
│   │   ├── ai/butler/route.ts        # Gemini AI 管家 API
│   │   └── mcp/
│   │       ├── route.ts              # 內建 MCP JSON-RPC API
│   │       ├── demo/route.ts         # 示範 MCP Server
│   │       └── proxy/route.ts        # 外部 MCP HTTP／SSE 代理
│   ├── globals.css                  # 全站樣式、主題變數與 RWD
│   ├── layout.tsx                   # 根版型與 metadata
│   └── page.tsx                     # 主要應用畫面與大部分互動狀態
├── components/
│   ├── common/
│   │   ├── logout-button.tsx        # 登出
│   │   └── theme-toggle.tsx         # 四種主題切換
│   └── features/
│       ├── ai-assistant/
│       │   └── mcp-tool-cards.tsx   # MCP 工具執行紀錄卡片
│       ├── groups/
│       │   ├── common-availability-matrix.tsx # 小組共同空檔矩陣
│       │   └── delete-group-button.tsx        # 刪除／退出小組
│       └── mcp/
│           └── mcp-hub-view.tsx     # 外部 MCP 管理介面元件（目前未掛載）
├── lib/
│   ├── ai-butler-agent.ts           # 意圖判斷、MCP 工具選擇與回覆組合
│   ├── ai-butler.ts                # 自然語言排程解析與刪除候選搜尋
│   ├── ai-gemini.ts                # Gemini Function Calling 多輪流程
│   ├── ai-persona.ts               # AI 人設資料與回覆格式
│   ├── ai-scheduling.ts             # 日期、時長、空檔與排程需求解析
│   ├── calendar.ts                  # 週／月日期計算
│   ├── groups.ts                    # 小組名稱驗證
│   ├── i18n.ts                      # 中／英文語系與日期文字
│   ├── invite.ts                    # 小組邀請碼暫存與連結處理
│   ├── schedules.ts                 # 時間區間、衝突、空檔與隱私純函式
│   ├── study-plan.ts                # 考試倒數讀書計畫與策略規則
│   ├── api/                          # Route Handler 共用 API 回應與輸入驗證工具
│   ├── mcp/
│   │   ├── client.ts                # MCP Client 與傳輸介面
│   │   ├── external.ts              # 外部 MCP HTTP／SSE 連線
│   │   ├── server.ts                # MCP Server 與 JSON-RPC 處理
│   │   ├── storage.ts               # 外部 MCP 設定的 Supabase／localStorage 儲存
│   │   ├── tools.ts                 # 內建 MCP 工具註冊
│   │   └── types.ts                 # MCP 型別
│   └── supabase/
│       ├── client.ts                # Supabase Browser Client
│       ├── server.ts                # Supabase Server Client
│       └── config.ts                # Supabase URL 與 publishable key
├── supabase/
│   └── migrations/
│       └── 20261210_mcp_servers.sql # 外部 MCP 設定資料表與 RLS
├── tests/
│   ├── e2e/                         # Playwright 測試
│   └── unit/                        # Vitest 測試
├── proxy.ts                         # 頁面路由的 Supabase Session 檢查
├── package.json
├── playwright.config.ts
└── vitest.config.mts
```

**主畫面集中式實作：** 目前行事曆、表單、對話面板、AI 提案與小組模式的大部分流程集中在 `app/page.tsx`。`lib/` 負責抽離日期計算、排程規則、AI 解析、人設與 MCP 等可重用邏輯；這不是完整的 Domain-Driven Design，也沒有每個領域獨立的 API／Service／Repository 層。

## 4. 應用程式執行流程

### 4.1 頁面與登入流程

```mermaid
flowchart TD
    A[使用者開啟網站] --> B[proxy.ts 檢查 Supabase Session]
    B -->|未登入| C[導向 /login]
    B -->|已登入| D[app/page.tsx 主畫面]
    C --> E[auth-form.tsx]
    E -->|註冊| F[Supabase Auth signUp]
    E -->|登入| G[Supabase Auth signInWithPassword]
    G --> D
    D --> H[讀取個人類別與行程]
    D --> I[讀取小組與共享行程]
    H --> J[行事曆 UI]
    I --> J
```

- `proxy.ts` 透過 `createServerClient()` 讀取 Cookie，先呼叫 `auth.getClaims()`，驗證失敗時再以 `auth.getUser()` 查證。
- 未登入者造訪一般頁面會被導向 `/login`；已登入者造訪 `/login` 或 `/register` 會被導向 `/`。
- Proxy matcher 排除所有 `/api` 路徑，因此 API Route Handler 不會自動受到此頁面守衛保護。
- 註冊透過 Supabase Auth `signUp()`；成功後程式先執行本機 `signOut()`，再導回登入頁。是否需要 Email Confirmation 取決於 Supabase 專案設定。
- 登入使用 `signInWithPassword()`。登出按鈕使用 `signOut({ scope: "local" })`。

### 4.2 主畫面資料載入

登入後，`app/page.tsx` 會以瀏覽器端 Supabase Client 執行下列流程：

1. 取得目前登入者資料與 `user.id`。
2. 讀取該使用者的 `categories`；若尚無資料，嘗試建立「學習／工作／娛樂」預設類別。
3. 依 `owner_id` 讀取 `events`，並將時間轉換成畫面使用的日期與小時數。
4. 若網址含待加入的小組邀請碼，呼叫 `join_group_by_invite`。
5. 呼叫 `get_my_groups` 取得小組及成員資料。
6. 讀取 `app_group_events`，加入共享行程清單。
7. 切換至小組模式時，讀取 `app_group_busy`、`app_member_colors` 與 `get_my_group_busy_sharing`。

資料庫讀取／寫入成功後，前端會同步更新 React state，讓畫面立即反映本次操作結果。

### 4.3 行事曆與時間處理

- `lib/calendar.ts` 提供週曆及月曆日期陣列、週起始日與前後月份／週切換。
- 週曆以星期一作為一週起始日；月曆會補齊前後月份日期，使格線完整。
- 週曆主要顯示 06:00 至 24:00；月曆每格最多顯示三筆行程，其餘以筆數提示。
- 畫面提供週／月切換、前後移動、回到今天，以及手勢切換日期區間。
- 時間區間以數值小時表示，例如 `13.5` 代表 13:30；資料庫寫入時轉為 ISO 日期時間字串。
- 介面標示 `GMT+8`。時間轉換使用 JavaScript `Date`，實際本地顯示會受到執行環境時區設定影響。
- `lib/schedules.ts` 定義 `end > start` 的區間有效條件；兩個行程首尾相接不視為衝突，只有時間重疊才視為衝突。

## 5. 資料來源與持久化

### 5.1 Supabase 資料

| 資料表／RPC | 程式用途 | 說明 |
|---|---|---|
| `categories` | 個人行程類別 | 讀取、新增、修改、刪除；首次載入時建立三個預設類別。 |
| `events` | 個人行程 | 讀取、新增、修改、刪除；新增個人行程時 `is_group_public` 設為 `false`。 |
| `groups` | 小組資料 | 建立、修改小組名稱，以及讀取建立者資訊。 |
| `group_members` | 小組成員 | 建立小組時加入建立者；邀請加入由 RPC 處理。 |
| `app_group_events` | 小組共享行程 | 讀取、新增、刪除小組行程。此名稱可能是資料表或資料庫 View，實際型態需以 Supabase schema 為準。 |
| `app_member_colors` | 成員顏色 | 依小組及使用者儲存成員色彩。 |
| `mcp_servers` | 外部 MCP Server 設定 | `lib/mcp/storage.ts` 支援讀取、upsert、刪除；migration 建立此表與使用者層級 RLS。 |
| `join_group_by_invite` | 加入小組 | 以邀請碼加入，回傳小組 ID。 |
| `get_my_groups` | 取得小組 | 回傳目前使用者可加入的小組及成員資訊。 |
| `get_group_invite` | 取得邀請碼 | 供建立／複製小組邀請連結使用。 |
| `app_group_busy` | 取得成員忙碌區塊 | 小組畫面使用此 RPC 取得已遮罩的成員忙碌時段。 |
| `get_my_group_busy_sharing` | 讀取分享狀態 | 取得目前使用者在指定小組是否分享忙碌時間。 |
| `set_my_group_busy_sharing` | 更新分享狀態 | 開啟或關閉自己的小組忙碌時間分享。 |
| `app_remove_group` | 刪除／退出小組 | 依目前使用者與小組角色執行移除流程。 |

> **資料庫前置條件：** 本 repository 沒有提供上述主要行程／小組資料表及 RPC 的完整建立 SQL。部署前必須確認 Supabase 專案已存在主畫面使用的 tables、views 與 functions。`supabase/migrations/20261214_domain_rls_policies.sql` 為既有 `categories`、`events`、`groups`、`group_members`、`app_member_colors` 和 `app_group_events` 啟用 RLS，並限制個人資料只能由擁有者存取、小組資料只能由成員存取；小組邀請及退出仍由 RPC 處理。此遷移會替換這些資料表上的既有 policies，並要求 `app_group_events` 是資料表（或 partitioned table）；若實際上是 View，必須先將相同的成員隔離政策套用至其底層資料表再部署。因 RPC 定義未納入 repository，部署前也必須確認所有涉及成員、邀請及忙碌資料的 RPC 會自行驗證 `auth.uid()`，尤其是 `SECURITY DEFINER` 函式。

### 5.2 瀏覽器 localStorage

以下資料目前保存在使用者瀏覽器，不等同於雲端同步資料：

| 資料 | Key／規則 | 用途與限制 |
|---|---|---|
| 語言 | `riri-language` | 中／英文偏好。 |
| 主題 | `riri-theme-mode` | 淺粉、淺藍、深粉、深藍。 |
| AI 對話 | `butler-chat:{userId}:{scope}` | 個人與小組對話分開保存；最多保留最近 100 則字串訊息。 |
| AI 人設 | `butler-personas:{userId}` | 已保存人設與目前使用的人設；另有舊版單一人設 key 相容處理。 |
| 隱藏的小組行程 | `hidden-group-events:{userId}` | 只控制自己個人行事曆是否顯示該共享行程，不會刪除小組行程。 |
| 讀書計畫鎖定標記 | `locked-study-events:{userId}` | 將已確認的讀書行程標示為鎖定；標記不存於行程資料表。 |
| 固定行程標記 | `fixed-events:{userId}` | 保存排程邏輯使用的固定行程 ID。 |
| 外部 MCP 設定備援 | `riri-external-mcp-servers-v1` | Supabase 設定載入失敗或未登入時的本機備援。 |

瀏覽器資料可能因清除網站資料、換裝置或更換瀏覽器而遺失。聊天、人設、隱藏狀態與鎖定標記目前沒有統一的跨裝置雲端同步機制。

## 6. 功能領域與核心規則

### 6.1 個人行程與類別

- 預設類別為「學習」、「工作」、「娛樂」；類別與行程均透過 Supabase 儲存。
- 使用者可新增自訂類別、修改名稱與顏色，以及刪除類別。
- 刪除類別前，程式會先將該類別的個人行程移至另一個既有類別，再刪除原類別。
- 新增／修改行程前會檢查標題、時間順序、最早開始時間、是否為過去時間，以及同日行程衝突。
- 編輯鎖定讀書行程時會再詢問使用者是否要繼續。
- 目前行程卡片以點擊開啟編輯，沒有實作拖曳移動行程。

### 6.2 小組協作與隱私

- 建立小組時會寫入 `groups`，並將建立者加入 `group_members`。
- 邀請連結將邀請碼放在 URL hash（`#invite=...`）；頁面載入後暫存邀請碼並透過 RPC 加入小組。
- 小組名稱驗證上限為 32 個字元。
- 小組成員可以建立共享行程、調整自己的成員顏色，以及開啟／關閉忙碌時間分享。
- 個人模式可選擇隱藏某筆小組共享行程；此操作只影響目前使用者的個人行事曆顯示。
- 小組模式中，自己的個人行程以「忙碌中」遮罩；其他成員由 `app_group_busy` 提供忙碌區塊，前端不以原始標題或類別顯示。
- 切換至小組模式時，程式每 30 秒與視窗重新取得焦點時更新忙碌資料；不是即時推播。
- 共同空檔矩陣以目前週曆的日期為範圍，計算 06:00–24:00 中至少一小時且所有目前參與比對的成員都沒有忙碌區塊的時段。
- 伺服器端如何驗證小組成員、忙碌分享權限與遮罩結果，取決於外部 Supabase RPC 與 RLS 實作；本 repository 未包含這些函式的 SQL 定義。

### 6.3 AI 管家主流程

目前主畫面會建立內建 MCP Server 與 `McpClient`，並以 `InProcessMcpTransport` 在同一執行環境呼叫工具。`lib/ai-butler-agent.ts` 先呼叫 `tools/list` 探索工具，再依文字特徵選擇適合的工具；排程解析使用專案內的規則式邏輯。

**內建工具（共 9 個）：**

| 工具 | 用途 |
|---|---|
| `schedule_tasks` | 解析自然語言排程需求並產生行程提案。 |
| `find_available_slots` | 依日期與連續時長尋找可用空檔。 |
| `list_events` | 依日期或關鍵字查詢行程。 |
| `find_events_to_delete` | 搜尋符合使用者刪除描述的候選行程；本工具不直接刪除。 |
| `get_current_date` | 回覆目前日期與星期。 |
| `create_study_plan` | 產生考試倒數讀書計畫。 |
| `modify_study_session` | 修改讀書時段；鎖定時段需明確確認，且不可移至考試日或之後。 |
| `check_entertainment_allowed` | 依讀書策略檢查是否可安排娛樂。 |
| `analyze_study_progress` | 根據提供的讀書時段與完成 ID 計算進度及逾期項目。 |

**提案生命週期：**

```mermaid
flowchart TD
    A[使用者輸入文字] --> B[AI 管家辨識意圖]
    B --> C[tools/list 探索內建工具]
    C --> D[呼叫排程／查詢工具]
    D --> E{工具結果}
    E -->|需要排程| F[產生提案，不立即寫入]
    E -->|查詢| G[整理空檔／行程回覆]
    E -->|刪除意圖| H[列出刪除候選]
    F --> I[使用者檢視、編輯或取消]
    I -->|確認| J[再次檢查衝突並寫入 Supabase]
    I -->|取消| K[不新增行程]
    H --> L[使用者選擇隱藏或刪除]
```

- 排程提案在使用者確認前不會寫入資料庫。
- 提案可調整日期、時間與內容，也可移除個別提案列。
- 遇到衝突時，系統會提供附近替代時段；部分個人單筆提案可選擇取代衝突行程。
- 讀書計畫衝突處理可提出移動一般個人行程的方案，使用者另行確認後才執行。
- 使用者可透過 AI 尋找刪除候選；刪除仍需在候選卡片上確認。
- 個人與小組兩種對話脈絡分開保存。

### 6.4 讀書計畫

`lib/study-plan.ts` 定義兩種策略：

| 模式 | 名稱 | 規則 |
|---|---|---|
| `chill` | 平均分散排程 | 將章節複習平均分散在考試前的可用日期。 |
| `parent` | 優先安排讀書 | 從今天開始優先安排章節，最後一次總複習安排在考試前一天；未完成的複習可能阻擋較早的娛樂提案。 |

其他排程規則：

- 考試日期必須是未來日期，考試當天不安排複習。
- 預設每次一小時、每日最多四小時、可排時段為 08:00–22:00。
- 會避開既有忙碌時段，今天的第一個候選時間也不得早於現在時間（並以半小時為單位進位）。
- 成功產生的讀書時段會標記為 `locked`；前端確認寫入後，鎖定 ID 目前存在 localStorage。
- `analyze_study_progress` 可接受已完成時段 ID，但目前主畫面沒有完成勾選流程，也沒有將完成 ID 傳入一般 AI 對話的 MCP Context；因此不可將其描述為已完整提供的使用者進度管理介面。
- 主畫面目前固定使用 `planMode = "chill"`。`parent` 策略可由底層工具／Gemini API 的參數使用，但主畫面尚未提供策略切換控制。

### 6.5 MCP 與 Gemini

**內建 MCP API**

- `GET /api/mcp`：回傳伺服器資訊、工具數量及工具名稱／描述。
- `POST /api/mcp`：接收 JSON-RPC 2.0 請求，可選擇附帶 `McpExecutionContext`。
- `POST /api/mcp/demo`：提供示範工具 `get_weather_brief`、`suggest_pomodoro_plan`、`break_down_task`。天氣文字由程式內的預設資料產生，並非即時天氣服務。

**Gemini API**

- `POST /api/ai/butler` 接收對話文字、歷史訊息、人設、讀書策略、行事曆 Context、外部伺服器工具清單與使用者確認狀態。
- 使用 Gemini 2.5 Flash；最多執行五輪 Tool Calling。
- API Key 可由請求 `apiKey` 提供，或由伺服器環境變數 `GEMINI_API_KEY` 提供。
- 此 Route Handler 與主畫面現行的規則式 AI 管家是分開的流程。

**外部 MCP**

- `lib/mcp/external.ts` 支援 Streamable HTTP 與傳統 SSE，請求逾時設定為 15 秒。
- `POST /api/mcp/proxy` 提供 `test`、`listTools`、`callTool` 操作。
- 外部設定型別包含 URL、傳輸方式、自訂 HTTP Headers、啟用狀態與是否需要執行前確認。
- `mcp_servers` migration 啟用 RLS，讓每位登入使用者管理自己的 MCP 設定。
- `McpHubView` 已包含新增、編輯、測試伺服器及手動呼叫工具的 UI，但目前沒有被 `app/page.tsx` 引入或掛載。

## 7. API 路由與回應格式

Route Handler 輸入驗證使用 Zod。新增的驗證失敗以 HTTP 400 回傳 Envelope `{ success: false, error: { code, message } }`，`code` 為 `VALIDATION_ERROR`；未登入呼叫受保護 API 時以 HTTP 401 回傳相同 Envelope，`code` 為 `UNAUTHENTICATED`。MCP JSON-RPC 端點維持 JSON-RPC 錯誤格式；未登入呼叫受保護的 `/api/mcp` 時，以 HTTP 401 回傳 JSON-RPC error，`code: -32001`、`message: "UNAUTHENTICATED"`。

所有端點既有的成功回應格式均維持不變。JSON-RPC 端點的協定錯誤也維持 JSON-RPC 格式。

| 方法與路徑 | 用途 | 實際回應概況 | 目前認證狀態 |
|---|---|---|---|
| `POST /api/ai/butler` | 呼叫 Gemini AI 管家 | 成功時回傳 `runGeminiButlerLoop()` 結果，格式不變；驗證失敗使用 HTTP 400 Envelope。 | 需登入。 |
| `GET /api/mcp` | 查看內建 MCP 工具 | 成功時 `{ ok, protocolVersion, serverInfo, toolsCount, tools }`，格式不變；未登入時回 HTTP 401 JSON-RPC error（`-32001`、`UNAUTHENTICATED`）。 | 需登入。 |
| `POST /api/mcp` | 執行內建 MCP JSON-RPC | 成功時回傳 JSON-RPC response，格式不變；未登入時為 HTTP 401 JSON-RPC error（`-32001`、`UNAUTHENTICATED`）。 | 需登入。 |
| `POST /api/mcp/demo` | 執行示範 MCP 工具 | 回傳 JSON-RPC response，格式不變。 | 公開，不需登入。 |
| `POST /api/mcp/proxy` | 呼叫外部 MCP Server | 成功時 `{ ok: true, ...output }`，格式不變；新增的驗證／認證錯誤使用 Envelope。 | 需登入。 |

`/api/mcp/demo` 維持公開，因為 `mcp-hub-view` 會經由 `/api/mcp/proxy` 由伺服器端呼叫此端點，不應要求該伺服器端呼叫者另行提供使用者 Session。E2E 測試僅在 development、`E2E_TEST_MODE=true` 且請求帶有 `riri-e2e-session` cookie 時繞過受保護 API 的登入檢查；此機制不適用於 production。

### 7.1 安全注意事項

- `proxy.ts` 的 matcher 明確排除 `/api`，所以不能把頁面登入保護視為 API 的存取控制。
- 所有標示為需登入的 API 都必須自行驗證 Supabase Session，並在伺服器端確認資源權限。
- 直接由瀏覽器操作資料表時，資料安全須仰賴 Supabase RLS。請勿只依賴前端是否顯示某個按鈕。
- `mcp_servers` migration 已對該資料表設定 RLS，但其他資料表與 RPC 的政策必須另行確認。
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` 是公開用的 publishable key；不得將 service-role／secret key 放進任何 `NEXT_PUBLIC_` 變數。
- 外部 MCP Headers 可能包含憑證。不要將含 Token 的設定、日誌或截圖提交到版本控制。

## 8. 測試策略與現有測試

### 8.1 指令

```bash
npm run lint
npm run test:unit
npm run test:e2e
npm run build
```

- Vitest 設定只收集 `tests/unit/**/*.test.ts`。
- Playwright 設定位於 `playwright.config.ts`，使用 Desktop Chrome，Base URL 為 `http://127.0.0.1:3100`，並自動啟動 `npm run dev -- --hostname 127.0.0.1 --port 3100`。
- Playwright E2E 使用隔離的 Supabase Auth／REST 假資料；只有 development server 設定 `E2E_TEST_MODE=true` 且請求帶有 `riri-e2e-session` cookie 時，頁面 Proxy 與受保護 API 才略過 Session 驗證。Production 不接受此測試模式。
- `npm run test:e2e` 對應 `playwright test`。

### 8.2 測試涵蓋範圍

| 測試領域 | 主要檔案 | 涵蓋內容 |
|---|---|---|
| 登入與註冊 | `tests/e2e/auth.spec.ts` | 登入成功／失敗、欄位驗證、註冊密碼驗證、未登入頁面重新導向。 |
| 行事曆 | `tests/e2e/calendar.spec.ts` | 行程新增、時間驗證、過去時間限制、類別篩選、週／月導覽、AI 提案、衝突、隱私遮罩、小組行程。 |
| 日期邏輯 | `tests/unit/calendar.test.ts` | 週與月日期計算、月份切換。 |
| 行程與類別 | `tests/unit/schedules.test.ts`、`categories.test.ts` | 時間有效性、衝突、首尾相接、過去行程、類別名稱與色碼。 |
| 小組與隱私 | `tests/unit/groups.test.ts`、`privacy.test.ts`、`common-availability.test.ts` | 小組名稱、遮罩規則與共同空檔。 |
| AI 與排程 | `tests/unit/ai-scheduling.test.ts`、`ai-butler-mcp.test.ts`、`study-plan.test.ts` | 意圖解析、空檔、讀書計畫、人設與 MCP 工具呼叫。 |
| MCP | `tests/unit/mcp.test.ts`、`external-mcp.test.ts` | JSON-RPC、工具呼叫、外部 URL／傳輸與工具 schema。 |

測試名稱部分沿用 `AC-...` 編號，但目前並非所有 User Story 驗收條件都有一對一測試；不要將現有測試覆蓋範圍解讀為完整驗收或資料庫 RLS 安全稽核。

## 9. 開發與變更原則

1. 修改排程演算法時，優先將可獨立測試的規則放在 `lib/calendar.ts`、`lib/schedules.ts`、`lib/ai-scheduling.ts` 或 `lib/study-plan.ts`，並更新相對應的 Vitest 測試。
2. 修改 Supabase 欄位、View 或 RPC 時，先核對實際 Supabase schema；若變更需要 SQL，應同步提交 migration，並確認 RLS 與資料權限。
3. 修改 API 時，需明確記錄請求欄位、回應格式、認證方式及錯誤狀態，不假設各端點共用相同 Envelope。
4. 修改 MCP 工具時，同步更新工具定義、執行 handler、AI 工具選擇流程與測試。
5. 修改主畫面互動時，注意 `app/page.tsx` 有大量依賴同一份 state 的功能；改動前應確認個人／小組 scope、提案、刪除候選與日期檢視是否互相影響。
6. 將「已實作」、「底層已有但尚未接入 UI」及「尚未實作」分開記錄，避免以規劃文件取代程式現況。
