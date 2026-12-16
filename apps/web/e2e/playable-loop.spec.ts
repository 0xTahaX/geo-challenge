import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function expectNoSevereAxe(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter(({ impact }) => impact === "serious" || impact === "critical")
      .map(({ id, nodes }) => ({
        id,
        targets: nodes.map(({ target }) => target),
      })),
  ).toEqual([]);
}

async function activateByKeyboard(
  page: Page,
  locator: ReturnType<Page["getByRole"]>,
) {
  await locator.focus();
  await page.keyboard.press("Enter");
}

async function createAndEnterProfile(page: Page) {
  await page.goto("/profile/new");
  await activateByKeyboard(page, page.getByRole("button", { name: "ادامه" }));
  await activateByKeyboard(page, page.getByRole("button", { name: "ادامه" }));
  await activateByKeyboard(page, page.getByRole("button", { name: "ادامه" }));
  await activateByKeyboard(
    page,
    page.getByRole("button", { name: "بدون پین ادامه بده" }),
  );
  await expect(
    page.getByRole("heading", { name: "پروفایل آماده است!" }),
  ).toBeVisible();
  await activateByKeyboard(
    page,
    page.getByRole("link", { name: "رفتن به فهرست پروفایل‌ها" }),
  );
  await activateByKeyboard(page, page.getByRole("button", { name: "انتخاب" }));
  await expect(page).toHaveURL(/\/home$/u, { timeout: 20_000 });
  await expect(page.getByText("نسخهٔ آزمایشی: محتوای ساختگی")).toHaveCount(0);
  await expectNoSevereAxe(page);
}

test("fictional journey completes, awards progress, and persists after reload", async ({
  page,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_CONTENT_MODE === "verified",
    "fixture content is intentionally hidden in verified mode",
  );
  await createAndEnterProfile(page);
  await expect(page.getByRole("link", { name: "شروع مرحله" })).toHaveCount(2);
  await expect(page.locator(".wallet-grid dd").first()).toHaveText("0");
  await expectNoSevereAxe(page);
  await page.getByRole("link", { name: "شروع مرحله" }).first().click();
  await expect(page.getByText("نسخهٔ آزمایشی: محتوای ساختگی")).toBeVisible();
  await expectNoSevereAxe(page);
  let answered = 0;
  while (
    !(await page.getByRole("heading", { name: "مرحله تمام شد!" }).count()) &&
    answered < 12
  ) {
    if (
      await page.getByRole("button", { name: "ادامه", exact: true }).count()
    ) {
      await expectNoSevereAxe(page);
      const continueButton = page.getByRole("button", {
        name: "ادامه",
        exact: true,
      });
      await continueButton.focus();
      await page.keyboard.press("Enter");
      continue;
    }
    if (answered === 0) {
      const hint = page.getByRole("button", { name: "راهنما" });
      await hint.focus();
      await page.keyboard.press("Enter");
    }
    const choices = page.locator(".choice-option input[type=radio]");
    await expect(choices.first()).toBeVisible();
    await choices.first().focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    answered += 1;
  }
  await expect(
    page.getByRole("heading", { name: "مرحله تمام شد!" }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("پیشرفت ذخیره شد.")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText(/پاسخ درست:/u)).toHaveCount(0);
  await expect(page.locator(".result-stars")).toBeVisible();
  await expectNoSevereAxe(page);
  await page.getByRole("link", { name: "بازگشت به فهرست مرحله‌ها" }).click();
  await expect(page.getByText("امتیاز تجربه")).toBeVisible();
  await expect(page.getByText("سکه")).toBeVisible();
  await expect(page.getByText("بهترین ستاره‌ها")).toBeVisible();
  await expectNoSevereAxe(page);
  await page.reload();
  await expect(page.getByText("بهترین ستاره‌ها")).toBeVisible();
  await expectNoSevereAxe(page);
});

test("leaving an unfinished level confirms and does not save results", async ({
  page,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_CONTENT_MODE === "verified",
    "fixture content is intentionally hidden in verified mode",
  );
  await createAndEnterProfile(page);
  await page.getByRole("link", { name: "شروع مرحله" }).first().click();
  await page.getByRole("button", { name: "ترک مرحله" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await expectNoSevereAxe(page);
  await page.getByRole("button", { name: "ادامهٔ بازی" }).click();
  await page.getByRole("button", { name: "ترک مرحله" }).click();
  await page.getByRole("link", { name: "بله، خارج شو" }).click();
  await expect(page).toHaveURL(/\/home$/u);
  await expect(page.getByText("بهترین ستاره‌ها")).toBeVisible();
  await expect(page.locator(".level-card").first()).toContainText("☆☆☆");
});

test("verified mode displays no fixture entities or levels", async ({
  page,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_CONTENT_MODE !== "verified",
    "requires verified content mode",
  );
  await createAndEnterProfile(page);
  await expect(page.getByText("به‌زودی", { exact: true })).toBeVisible();
  await expect(
    page.getByText(/کشور آزمایشی|پایتخت آزمایشی|منطقهٔ خیالی/u),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "شروع مرحله" })).toHaveCount(0);
  await expectNoSevereAxe(page);
});
