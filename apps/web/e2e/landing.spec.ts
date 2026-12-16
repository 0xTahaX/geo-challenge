import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("landing page is Persian RTL and links to login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Geo Challenge");
  await expect(page.locator("html")).toHaveAttribute("lang", "fa");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(
    page.getByRole("heading", { name: "آماده‌ای جهان را کشف کنی؟" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "شروع بازی" })).toHaveAttribute(
    "href",
    "/login",
  );
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (item) => item.impact === "serious" || item.impact === "critical",
    ),
  ).toEqual([]);
});
