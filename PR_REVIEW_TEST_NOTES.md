# PR Review 測試補強說明

## 新增／整理的測試

| 檔案 | 對應驗收條件 | 驗證內容 |
|---|---|---|
| `tests/unit/categories.test.ts` | AC-1.3-2、AC-1.3-3 | 類別名稱空白、重複、長度、顏色格式 |
| `tests/unit/common-availability.test.ts` | AC-4.2-1、AC-4.2-2、AC-4.2-3 | 多成員共同空檔、無空檔、單一成員、無成員與無效時長 |
| `tests/unit/privacy.test.ts` | AC-4.1-1、AC-4.1-3、AC-4.1-4 | 非擁有者遮罩、擁有者可見、分享後可見、非成員不可見 |
| `tests/e2e/mcp-api.spec.ts` | AC-5.2-1、AC-5.2-2、AC-5.2-3 | 透過啟動中的 Next.js HTTP API 驗證 MCP metadata、JSON-RPC initialize/list/call 與無效請求 |
| `.github/workflows/ci.yml` | PR CI | 在 GitHub Actions 執行 lint、unit tests、Playwright E2E |

原本 `tests/unit/schedules.test.ts` 已包含類別、共同空檔與隱私 helper 測試；本補丁將這些測試搬到獨立檔案，避免同一案例重複執行。

## 安裝與執行

```bash
npm ci
npm run test:unit
npx playwright install --with-deps chromium
npm run test:e2e
```

## 重要限制：不能以這批測試宣稱 Supabase 真實資料庫已驗證

目前 repository 未附完整的核心資料表 schema／migrations，也沒有提供可供 CI 使用的 Supabase 測試專案憑證。因此這批 Playwright 測試驗證的是「真實啟動的 Next.js HTTP API → MCP JSON-RPC handler → 工具邏輯」資料流，並非真實 Supabase Auth、PostgREST、資料庫寫入或 RLS 整合測試。

要通過「Supabase 真實資料流」審查，仍須先提供完整可重建的 Supabase schema/migrations，並設定 GitHub Actions secrets（測試專案 URL、publishable/anon key，以及必要的測試帳號憑證）；之後才能新增不使用 Mock 的資料庫整合測試。不要把測試資料直接寫入正式 Supabase 專案。

此外，CI workflow 已建立，但是否全數通過，必須推送至 GitHub 後由實際 Actions 執行結果確認；本補丁不預先宣稱 CI 已通過。
