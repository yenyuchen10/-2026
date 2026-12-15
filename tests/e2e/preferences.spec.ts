import { expect, test } from "@playwright/test";
import { loginAsE2EUser } from "./support/supabase-fixture";

test.beforeEach(async ({ page }, testInfo) => {
  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL !== "string") throw new Error("Playwright baseURL must be configured");
  await loginAsE2EUser(page, baseURL);
});

test("AC-6.1-1 switches the interface language and restores it after reload", async ({ page }) => {
  const languageSwitch = page.getByRole("group", { name: /^(語言|Language)$/ });

  await languageSwitch.getByRole("button", { name: "EN" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("group", { name: "Language" }).getByRole("button", { name: "EN" }))
    .toHaveAttribute("aria-pressed", "true");

  await page.reload();

  const restoredLanguageSwitch = page.getByRole("group", { name: "Language" });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(restoredLanguageSwitch.getByRole("button", { name: "EN" })).toHaveAttribute("aria-pressed", "true");
});

test("AC-6.2-1 switches the color theme and restores it after reload", async ({ page }) => {
  const themeSwitch = page.getByRole("group", { name: "色彩主題" });
  const darkBlueTheme = themeSwitch.getByRole("button", { name: "切換至深藍主題" });

  await darkBlueTheme.click();
  await expect(darkBlueTheme).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-palette", "blue");

  await page.reload();

  const restoredTheme = page.getByRole("group", { name: "色彩主題" })
    .getByRole("button", { name: "切換至深藍主題" });
  await expect(restoredTheme).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-palette", "blue");
});
