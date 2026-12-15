import { expect, test } from "@playwright/test";

test("selects a mapped country with pointer and keyboard", async ({ page }) => {
  await page.goto("/");

  const iran = page.getByRole("button", { name: "ایران" });
  await expect(iran).toBeVisible();
  await iran.click();
  await expect(iran).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status").last()).toContainText(
    "انتخاب‌شده: ایران",
  );

  await iran.focus();
  await page.keyboard.press("Enter");
  await expect(iran).toHaveAttribute("aria-pressed", "true");
});
