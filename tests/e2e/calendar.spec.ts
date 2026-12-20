import { expect, test } from "@playwright/test";
import { loginAsE2EUser } from "./support/supabase-fixture";

const FIXED_TEST_TIME = new Date("2026-12-14T09:00:00+08:00");
const CLOCKED_TESTS = new Set([
  "AC-2.1-3 parses separate task durations and categories into a proposal",
  "AC-2.3-4 removes one suggestion and saves only the remaining proposal",
  "AC-2.1-5 aggregates continuous schedules into an editable date range",
  "AC-2.1-5 uses a date range editor for a three-day schedule",
  "AC-2.2-1 lists personal available slots on separate lines",
  "AC-2.3-1 only adds AI suggestions after confirmation",
  "AC-2.3-2 cancelling an AI proposal adds no events",
]);
let dateHelperBaseTime = FIXED_TEST_TIME;

function dateAfterDays(days: number) {
  const date = new Date(dateHelperBaseTime.getTime());
  date.setDate(date.getDate() + days);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function dateInNextWeek(weekday: number) {
  const date = new Date(dateHelperBaseTime.getTime());
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + 7 + weekday);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

async function showNextWeek(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "下一週" }).click();
}

async function showGroupMode(page: import("@playwright/test").Page) {
  await page.locator(".assistant-mode-bar")
    .getByRole("button", { name: "小組模式", exact: true })
    .click();
}

async function swipeCalendar(
  page: import("@playwright/test").Page,
  direction: "previous" | "next",
) {
  const toolbar = page.locator(".calendar-toolbar");
  const bounds = await toolbar.boundingBox();
  if (!bounds) throw new Error("Calendar toolbar is not visible");
  const startX = bounds.x + bounds.width * (direction === "next" ? 0.75 : 0.25);
  const endX = bounds.x + bounds.width * (direction === "next" ? 0.25 : 0.75);
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(startX, y);
  await page.mouse.down();
  await page.mouse.move(endX, y, { steps: 5 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }, testInfo) => {
  if (CLOCKED_TESTS.has(testInfo.title)) {
    dateHelperBaseTime = FIXED_TEST_TIME;
    await page.clock.install({ time: FIXED_TEST_TIME });
    await page.clock.resume();
  } else {
    dateHelperBaseTime = new Date();
  }

  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL !== "string") throw new Error("Playwright baseURL must be configured");
  await loginAsE2EUser(page, baseURL);
});

test("AC-1.2-2 creates a categorized event in the calendar", async ({ page }) => {
  await showNextWeek(page);
  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("行程標題").fill("完成介面提案");
  await page.getByRole("combobox").first().selectOption("工作");
  await page.getByLabel("日期").fill(dateInNextWeek(1));
  await page.getByLabel("開始時間").fill("10:00");
  await page.getByLabel("結束時間").fill("11:00");
  await page.getByRole("button", { name: "儲存行程" }).click();
  await expect(page.getByRole("button", { name: /完成介面提案/ })).toHaveCount(1);
  await showNextWeek(page);
  await expect(page.getByRole("button", { name: /完成介面提案/ })).toHaveCount(0);
  await page.getByRole("button", { name: "上一週" }).click();
  await expect(page.getByRole("button", { name: /完成介面提案/ })).toHaveCount(1);
});

test("AC-1.2-1 shows month, date, and weekday in each calendar day header", async ({ page }) => {
  const firstDay = page.locator(".day-heading").first();
  await expect(firstDay).toContainText(/週一/);
  await expect(firstDay).toContainText(/\d+月\d+日/);
});

test("AC-1.2-2 rejects an empty event title", async ({ page }) => {
  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByRole("button", { name: "儲存行程" }).click();
  await expect(page.getByRole("status")).toContainText("請輸入標題");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("AC-1.2-3 rejects an invalid event time range", async ({ page }) => {
  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("行程標題").fill("無效時段");
  await page.getByLabel("開始時間").fill("11:00");
  await page.getByLabel("結束時間").fill("10:00");
  await page.getByRole("button", { name: "儲存行程" }).click();
  await expect(page.getByRole("status")).toContainText("結束時間必須晚於開始時間");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("AC-1.2-6 selects a date directly and blocks past schedules", async ({ page }) => {
  await page.getByRole("button", { name: "新增行程" }).click();
  const dateInput = page.getByLabel("日期");
  await expect(dateInput).toHaveAttribute("min", dateAfterDays(0));
  await dateInput.fill("2000-01-01");
  await dateInput.evaluate((input) => input.removeAttribute("min"));
  await page.getByLabel("行程標題").fill("不應建立的過去行程");
  await page.getByLabel("開始時間").fill("10:00");
  await page.getByLabel("結束時間").fill("11:00");
  await page.getByRole("button", { name: "儲存行程" }).click();

  await expect(page.getByRole("status")).toContainText("不能安排已經過去的日期或時間");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("button", { name: /不應建立的過去行程/ })).toHaveCount(0);
});

test("AC-1.2-4 hides all events after clearing every category", async ({ page }) => {
  for (const name of ["學習", "工作", "娛樂", "運動"]) {
    const option = page.locator(".category-option").filter({ hasText: name }).first();
    await option.click();
  }
  await expect(page.locator(".event-card")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("AC-1.3-2 adds a custom category", async ({ page }) => {
  await page.getByRole("button", { name: "新增類別" }).first().click();
  await page.getByLabel("類別名稱").fill("社團");
  await page.getByRole("button", { name: "儲存類別" }).click();
  await expect(page.getByText("社團", { exact: true }).first()).toBeVisible();
});

test("AC-1.3-2 rejects a blank custom category name", async ({ page }) => {
  await page.getByRole("button", { name: "新增類別" }).first().click();
  await page.getByRole("button", { name: "儲存類別" }).click();
  await expect(page.getByRole("status")).toContainText("請輸入類別名稱");
});

test("AC-1.3-3 rejects a duplicate custom category name", async ({ page }) => {
  await page.getByRole("button", { name: "新增類別" }).first().click();
  await page.getByLabel("類別名稱").fill("運動");
  await page.getByRole("button", { name: "儲存類別" }).click();
  await expect(page.getByRole("status")).toContainText("類別名稱已存在");
});

test("AC-1.4-2 rejects saving an event in an occupied interval", async ({ page }) => {
  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("日期").fill(dateAfterDays(1));
  await page.getByLabel("行程標題").fill("既有未來行程");
  await page.getByLabel("開始時間").fill("11:00");
  await page.getByLabel("結束時間").fill("12:00");
  await page.getByRole("button", { name: "儲存行程" }).click();

  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("行程標題").fill("衝突行程");
  await page.getByLabel("日期").fill(dateAfterDays(1));
  await page.getByLabel("開始時間").fill("11:30");
  await page.getByLabel("結束時間").fill("11:45");
  await page.getByRole("button", { name: "儲存行程" }).click();
  await expect(page.getByRole("status")).toContainText("這個時段已有行程");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("AC-2.1-4 does not send a blank AI prompt", async ({ page }) => {
  await expect(page.getByRole("button", { name: "送出訊息" })).toBeDisabled();
  await expect(page.getByRole("textbox", { name: "輸入排程需求" })).toBeEmpty();
  await expect(page.locator(".proposal-card")).toHaveCount(0);
});

test("AC-2.1-3 parses separate task durations and categories into a proposal", async ({ page }) => {
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "幫我這週三下午排 2 小時複習微積分，晚上排 1 小時打電動",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();

  const proposal = page.locator(".proposal-card");
  await expect(proposal.getByText("複習微積分", { exact: true })).toBeVisible();
  await expect(proposal.getByText("打電動", { exact: true })).toBeVisible();
  await expect(proposal.getByLabel("提案類別").nth(0)).toHaveValue("學習");
  await expect(proposal.getByLabel("提案類別").nth(1)).toHaveValue("娛樂");
  await expect(proposal.getByText(/12:00–14:00/)).toBeVisible();
  await expect(proposal.getByText(/18:00–19:00/)).toBeVisible();
  await expect(page.getByRole("button", { name: /複習微積分/ })).toHaveCount(0);
});

test("AC-2.3-4 removes one suggestion and saves only the remaining proposal", async ({ page }) => {
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "幫我這週三下午排 2 小時複習微積分，晚上排 1 小時打電動",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();

  const proposal = page.locator(".proposal-card");
  await expect(proposal.locator(".proposal-row")).toHaveCount(2);
  await proposal.getByRole("button", { name: "移除第 1 個提案" }).click();
  await expect(proposal.locator(".proposal-row")).toHaveCount(1);
  await expect(proposal.getByText("打電動", { exact: true })).toBeVisible();
  await expect(proposal.getByText("複習微積分", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "確認排程" }).click();
  await expect(page.getByRole("button", { name: /打電動/ })).toHaveCount(1);
  await expect(page.getByRole("button", { name: /複習微積分/ })).toHaveCount(0);
});

test("AC-2.1-1 creates an exam study plan from a conversational request", async ({ page }) => {
  const examDate = dateAfterDays(14);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    `我 ${examDate} 要考作業系統，總共 8 章，每次 2 小時，幫我安排讀書計畫。`,
  );
  await page.getByRole("button", { name: "送出訊息" }).click();

  const proposal = page.locator(".proposal-card");
  await expect(proposal.locator(".proposal-row")).toHaveCount(9);
  await expect(proposal.locator(".proposal-summary-table tbody tr")).toHaveCount(9);
  await expect(proposal.locator(".lock-badge")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /作業系統：第 1 章/ })).toHaveCount(0);
  await page.getByRole("button", { name: "確認排程" }).click();
  await expect(page.getByRole("button", { name: /作業系統：第 1 章/ }).first()).toBeVisible();
});

test("AC-2.3-5 offers nearby alternatives and an editable replacement for a conflicting request", async ({ page }) => {
  const date = dateInNextWeek(1);
  const [, month, day] = date.split("-");
  const suffix = Date.now();
  const title = `existing-conflict-${suffix}`;
  const replacementTitle = `跟家人吃飯 replacement-${suffix}`;
  await showNextWeek(page);
  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("行程標題").fill(title);
  await page.getByLabel("日期").fill(date);
  await page.getByLabel("開始時間").fill("12:00");
  await page.getByLabel("結束時間").fill("13:00");
  await page.getByRole("button", { name: "儲存行程" }).click();

  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    `${Number(month)}/${Number(day)} 12:00要${replacementTitle}`,
  );
  await page.getByRole("button", { name: "送出訊息" }).click();
  const conflict = page.locator(".proposal-card").filter({ hasText: "時段已有安排" });
  await expect(conflict).toContainText(title);
  const alternatives = conflict.locator("table").nth(1).locator("tbody tr");
  await expect(alternatives.first()).toBeVisible();
  expect(await alternatives.count()).toBeLessThanOrEqual(6);
  await conflict.getByRole("button", { name: "仍然要改" }).click();

  const proposal = page.locator(".proposal-card").filter({ hasText: "排程提案" });
  await expect(proposal.locator(".proposal-summary-table tbody tr")).toHaveCount(1);
  await expect(proposal.getByLabel("提案標題")).toHaveValue(replacementTitle);
  await expect(proposal.getByLabel("提案日期")).toHaveValue(date);
  await expect(proposal.getByLabel("提案類別")).toHaveValue("娛樂");
  await expect(proposal.getByLabel("提案開始時間")).toHaveValue("12:00");
  await proposal.getByLabel("提案標題").fill(`${replacementTitle} 已調整`);
  const savedTitle = `${replacementTitle} 已調整`;
  await proposal.getByRole("button", { name: "確認排程" }).click();
  await expect(page.getByRole("button", { name: new RegExp(title) })).toHaveCount(0);
  await expect(page.getByRole("button", { name: new RegExp(savedTitle) })).toHaveCount(1);

  await page.getByRole("button", { name: new RegExp(savedTitle) }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "刪除行程" }).click();
});

test("AC-2.1-5 aggregates continuous schedules into an editable date range", async ({ page }) => {
  const endDate = dateAfterDays(4);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "連續四天每天晚上11點吃飯",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();

  const proposal = page.locator(".proposal-card").filter({ hasText: "排程提案" });
  await expect(proposal.locator(".proposal-summary-table tbody tr")).toHaveCount(1);
  await expect(proposal.locator(".proposal-row")).toHaveCount(1);
  await expect(proposal.getByLabel("提案開始日期")).toHaveValue(dateAfterDays(0));
  await expect(proposal.getByLabel("提案結束日期")).toHaveValue(dateAfterDays(3));
  await proposal.getByLabel("提案結束日期").fill(endDate);
  await expect(proposal.getByLabel("提案結束日期")).toHaveValue(endDate);
  await expect(proposal.getByRole("button", { name: "確認排程" })).toBeVisible();
  await proposal.getByRole("button", { name: "取消", exact: true }).click();
});

test("AC-2.1-5 uses a date range editor for a three-day schedule", async ({ page }) => {
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "連續三天每天晚上11點吃飯",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();

  const proposal = page.locator(".proposal-card").filter({ hasText: "排程提案" });
  await expect(proposal.locator(".proposal-summary-table tbody tr")).toHaveCount(1);
  await expect(proposal.locator(".proposal-row")).toHaveCount(1);
  await expect(proposal.getByLabel("提案開始日期")).toHaveValue(dateAfterDays(0));
  await expect(proposal.getByLabel("提案結束日期")).toHaveValue(dateAfterDays(2));
  await proposal.getByRole("button", { name: "取消", exact: true }).click();
});

test("AC-2.1-3 creates one editable proposal row per requested lesson", async ({ page }) => {
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "我要讀八課課文幫我排時間 一週內讀完",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();

  const proposal = page.locator(".proposal-card");
  await expect(proposal.locator(".proposal-row")).toHaveCount(8);
  await expect(proposal.getByText("課文（第 1 課）", { exact: true })).toBeVisible();
  await expect(proposal.getByText("課文（第 8 課）", { exact: true })).toBeVisible();
  await expect(proposal.getByLabel("提案類別").first()).toHaveValue("學習");
});

test("AC-2.1-1 keeps personal and group chat histories separate when switching scopes", async ({ page }) => {
  const request = "今天幾月幾號";
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(request);
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.locator(".chat-user").filter({ hasText: request })).toBeVisible();

  const scopeSwitch = page.locator(".assistant-mode-bar");
  await showGroupMode(page);
  await expect(scopeSwitch.getByRole("button", { name: "小組模式" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".chat-user").filter({ hasText: request })).toHaveCount(0);

  await scopeSwitch.getByRole("button", { name: "個人行事曆" }).click();
  await expect(page.locator(".chat-user").filter({ hasText: request })).toBeVisible();
});

test("AC-2.1-2 explains an instruction that cannot be parsed", async ({ page }) => {
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill("你好嗎");
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.getByText(/我可以幫你排行程/)).toBeVisible();
  await expect(page.locator(".proposal-card")).toHaveCount(0);
});

test("AC-1.2-7 answers today's date and weekday", async ({ page }) => {
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill("今天幾月幾號");
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.locator(".chat-assistant").last()).toContainText(
    /今天是 \d{4} 年 \d{1,2} 月 \d{1,2} 日（星期[一二三四五六日]）。/,
  );
});

test("AC-2.2-5 answers which slots are free for the group", async ({ page }) => {
  await showGroupMode(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "下周哪些時間可以安排大家的開會時間",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();
  const answer = page.locator(".chat-assistant").last();
  await expect(answer).toContainText(/「週末探險隊」你與已開啟分享的成員下週至少 1 小時的空檔：/);
  await expect(answer).toContainText(/週一/);
  await expect(answer).toContainText(/週日/);

  await page.getByRole("textbox", { name: "輸入排程需求" }).fill("只有這一天嗎");
  await page.getByRole("button", { name: "送出訊息" }).click();
  const followUpAnswer = page.locator(".chat-assistant").last();
  await expect(followUpAnswer).toContainText(/已開啟分享的成員下週至少 1 小時的空檔：/);
  await expect(followUpAnswer).toContainText(/週一/);
  await expect(followUpAnswer).toContainText(/週日/);

  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "幫我安排下週一 1 小時小組會議",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();
  const proposal = page.locator(".proposal-card");
  await expect(proposal.getByText("小組會議", { exact: true })).toBeVisible();
  await expect(proposal.getByLabel("提案日期")).toHaveValue(dateInNextWeek(0));
  await expect(page.getByRole("button", { name: /小組會議/ })).toHaveCount(0);
  await page.getByRole("button", { name: "確認排程" }).click();
  await expect(page.getByRole("button", { name: /小組會議/ })).toHaveCount(1);
});

test("AC-2.2-1 lists personal available slots on separate lines", async ({ page }) => {
  await page.getByRole("button", { name: "查詢本週可用空檔" }).click();
  await page.getByRole("button", { name: "查詢空檔" }).click();

  const reply = page.locator(".chat-assistant").last();
  await expect(reply).toContainText("•");
  await expect(reply).toContainText(/\d{4}年\d{1,2}月\d{1,2}日/);
  const lines = (await reply.innerText()).split("\n");
  expect(lines.filter((line) => line.trimStart().startsWith("•")).length).toBeGreaterThan(1);
});

test("AC-2.3-1 only adds AI suggestions after confirmation", async ({ page }) => {
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill("幫我安排本週三兩小時複習微積分");
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.getByText("複習微積分", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /複習微積分/ })).toHaveCount(0);
  await page.getByRole("button", { name: "確認排程" }).click();
  await expect(page.getByRole("button", { name: /複習微積分/ })).toHaveCount(1);
});

test("AC-2.3-2 cancelling an AI proposal adds no events", async ({ page }) => {
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill("幫我安排本週三兩小時複習微積分");
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.getByText("排程提案", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByRole("button", { name: /複習微積分/ })).toHaveCount(0);
});

test("AC-2.3-3 rechecks and rejects a proposal after a new event conflicts", async ({ page }) => {
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "幫我下週三下午排 2 小時複習微積分",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.locator(".proposal-card").getByText(/目前無時間衝突/)).toBeVisible();

  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("行程標題").fill("新衝突行程");
  await page.getByLabel("日期", { exact: true }).fill(dateInNextWeek(2));
  await page.getByLabel("開始時間", { exact: true }).fill("13:00");
  await page.getByLabel("結束時間", { exact: true }).fill("14:00");
  await page.getByRole("button", { name: "儲存行程" }).click();

  await expect(page.locator(".proposal-card").getByText(/時段有衝突或已過去/)).toBeVisible();
  await page.getByRole("button", { name: "確認排程" }).click();
  await expect(page.getByRole("status")).toContainText("這個時段有衝突");
  await expect(page.getByRole("button", { name: /新衝突行程/ })).toHaveCount(1);
  await expect(page.getByRole("button", { name: /複習微積分/ })).toHaveCount(0);
});

test("AC-4.1-1 masks member private schedule details in group mode", async ({ page }) => {
  await showGroupMode(page);
  await expect(page.getByText("隱私保護已開啟")).toBeVisible();
  await expect(page.getByRole("button", { name: /忙碌中/ }).first()).toBeVisible();
  await expect(page.getByText("忙碌中", { exact: true }).first()).toBeVisible();
});

test("AC-3.1-1 creates a group and switches to its shared calendar", async ({ page }) => {
  await showGroupMode(page);
  await page.getByRole("button", { name: "建立小組" }).first().click();
  await page.getByLabel("小組名稱").fill("週三讀書會");
  await page.getByRole("button", { name: "建立小組" }).last().click();
  await expect(page.getByRole("heading", { name: "週三讀書會." })).toBeVisible();
  await expect(page.getByRole("button", { name: "複製邀請連結" })).toBeVisible();
});

test("AC-3.2-1 switches to a selected group calendar", async ({ page }) => {
  await showGroupMode(page);
  await page.getByRole("button", { name: /產品設計小組/ }).click();
  await expect(page.getByRole("heading", { name: "產品設計小組." })).toBeVisible();
});

test("AC-3.3-1 adds a shared group event and updates the group calendar", async ({ page }) => {
  await showGroupMode(page);
  await page.getByRole("button", { name: "新增行程" }).click();
  await page.getByLabel("行程標題").fill("週四晚上 8 點線上進度討論");
  await page.getByLabel("日期").fill(dateAfterDays(3));
  await page.getByLabel("開始時間").fill("20:00");
  await page.getByLabel("結束時間").fill("21:00");
  await page.getByRole("button", { name: "儲存行程" }).click();
  await expect(page.getByRole("button", { name: /週四晚上 8 點線上進度討論/ })).toHaveCount(1);
});

test("AC-4.3-3 confirms a group AI proposal before adding it", async ({ page }) => {
  await showGroupMode(page);
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill("幫我們小組安排 2 小時小組專題討論");
  await page.getByRole("button", { name: "送出訊息" }).click();
  const proposal = page.locator(".proposal-card");
  await expect(proposal.getByText(/專題討論/)).toBeVisible();
  await expect(proposal.locator(".proposal-row")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /專題討論/ })).toHaveCount(0);
  await page.getByRole("button", { name: "確認排程" }).click();
  await expect(page.getByRole("button", { name: /專題討論/ })).toHaveCount(1);
});

test("AC-4.3-3 cancelling a group proposal adds no shared event", async ({ page }) => {
  await showGroupMode(page);
  await showNextWeek(page);
  await page.getByRole("textbox", { name: "輸入排程需求" }).fill(
    "幫我們小組安排 2 小時小組專題討論",
  );
  await page.getByRole("button", { name: "送出訊息" }).click();
  await expect(page.locator(".proposal-card").getByText(/專題討論/)).toBeVisible();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByRole("button", { name: /專題討論/ })).toHaveCount(0);
});

test("AC-1.2-1 navigates between actual weeks and months", async ({ page }) => {
  const weekRange = page.locator(".week-range");
  const initialWeek = await weekRange.innerText();

  await page.getByRole("button", { name: "下一週" }).click();
  await expect(weekRange).not.toHaveText(initialWeek);
  await expect(page.getByRole("grid", { name: "週行事曆" })).toBeVisible();

  await page.getByRole("button", { name: "上一週" }).click();
  await expect(weekRange).toHaveText(initialWeek);

  await page.getByRole("button", { name: "下一週" }).click();
  await page.getByRole("button", { name: "今天" }).click();
  await expect(weekRange).toHaveText(initialWeek);

  await page.getByRole("button", { name: "月", exact: true }).click();
  await expect(page.getByRole("grid", { name: "月行事曆" })).toBeVisible();
  await expect(page.getByRole("button", { name: "月", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "週", exact: true })).toHaveAttribute("aria-pressed", "false");
  const initialMonth = await weekRange.innerText();

  await page.getByRole("button", { name: "下個月" }).click();
  await expect(weekRange).not.toHaveText(initialMonth);
  await page.getByRole("button", { name: "上個月" }).click();
  await expect(weekRange).toHaveText(initialMonth);

  await page.getByRole("button", { name: "下個月" }).click();
  await page.getByRole("button", { name: "今天" }).click();
  await expect(weekRange).toHaveText(initialMonth);
});

test("AC-1.2-1 swipes the calendar to previous and next weeks", async ({ page }) => {
  const weekRange = page.locator(".week-range");
  const initialWeek = await weekRange.innerText();

  await swipeCalendar(page, "next");
  await expect(weekRange).not.toHaveText(initialWeek);
  await swipeCalendar(page, "previous");
  await expect(weekRange).toHaveText(initialWeek);
});
