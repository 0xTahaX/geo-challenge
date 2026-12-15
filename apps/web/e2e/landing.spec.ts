import { expect, test } from "@playwright/test";

test("foundation landing page renders Persian RTL with the expected font family", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Geo Challenge");
  await expect(page.locator("html")).toHaveAttribute("lang", "fa");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(
    page.getByRole("heading", { level: 1, name: "Geo Challenge" }),
  ).toBeVisible();

  const fontFamily = await page
    .locator("body")
    .evaluate((element) => getComputedStyle(element).fontFamily);
  expect(fontFamily).toContain("Vazirmatn");
  await expect(
    page.getByRole("heading", { level: 2, name: "کاوش نقشهٔ جهان" }),
  ).toBeVisible();
});
