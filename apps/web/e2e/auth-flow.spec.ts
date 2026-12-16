import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

async function expectNoSevereAxe(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations
      .filter(
        (violation) =>
          violation.impact === "serious" || violation.impact === "critical",
      )
      .map(({ id, impact, help, nodes }) => ({
        id,
        impact,
        help,
        targets: nodes.map((node) => node.target),
      })),
  ).toEqual([]);
}

test("student profile, PIN lockout, session, home, logout, deletion and teacher placeholder", async ({
  page,
  context,
}) => {
  const sessionBodies: unknown[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/session") && request.method() === "POST") {
      const body = request.postData();
      if (body) sessionBodies.push(JSON.parse(body) as unknown);
    }
  });

  await page.goto("/");
  await expectNoSevereAxe(page);
  await page.getByRole("link", { name: "شروع بازی" }).click();
  await expect(page).toHaveURL(/\/login$/u);
  await expectNoSevereAxe(page);
  await page.getByRole("link", { name: "دانش‌آموزم" }).click();
  await expect(page).toHaveURL(/\/login\/student$/u);
  await expectNoSevereAxe(page);
  await page.getByRole("link", { name: "پروفایل جدید" }).click();
  await expect(page).toHaveURL(/\/profile\/new$/u);
  await expectNoSevereAxe(page);

  await page.getByRole("button", { name: "آواتار ۲" }).click();
  await page.getByRole("button", { name: "ادامه" }).click();
  await expectNoSevereAxe(page);
  await page.getByLabel("نام مستعار").fill("پلنگ کنجکاو");
  await page.getByRole("button", { name: "ادامه" }).click();
  await page.getByRole("radio", { name: /میانی/u }).check();
  await expectNoSevereAxe(page);
  await page.getByRole("button", { name: "ادامه" }).click();
  await expectNoSevereAxe(page);
  await page.getByLabel("پین چهاررقمی", { exact: true }).fill("۱۲۳۴");
  await page.getByLabel("تکرار پین").fill("1234");
  await page.getByRole("button", { name: "ساخت پروفایل" }).click();
  await expect(
    page.getByRole("heading", { name: "پروفایل آماده است!" }),
  ).toBeVisible({ timeout: 20_000 });
  await expectNoSevereAxe(page);

  await page.getByRole("link", { name: "رفتن به فهرست پروفایل‌ها" }).click();
  await expect(page.getByText("پلنگ کنجکاو")).toBeVisible();
  await expectNoSevereAxe(page);
  const backLink = page.getByRole("link", { name: "بازگشت به ورود" });
  const selectProfile = page.getByRole("button", { name: "دانش‌آموزم" });
  await page.keyboard.press("Tab");
  await expect(backLink).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(selectProfile).toBeFocused();
  await page.keyboard.press("Enter");
  const pinInput = page.getByLabel("پین چهاررقمی", { exact: true });
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(pinInput).toBeFocused();
  await expectNoSevereAxe(page);
  await page.clock.install({ time: new Date("2026-12-16T12:00:00.000Z") });

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    await page.keyboard.press("Control+A");
    await page.keyboard.type("0000");
    await page.keyboard.press("Enter");
    if (attempt < 5) {
      await expect(
        page.getByText("پین درست نیست. دوباره تلاش کن."),
      ).toBeVisible();
    }
  }
  const persistedAttempts = await page.evaluate(
    () =>
      new Promise<{ failures: number; lockedUntil: string | null }>(
        (resolve, reject) => {
          const openRequest = indexedDB.open("geo-challenge-v1");
          openRequest.onerror = () => reject(openRequest.error);
          openRequest.onsuccess = () => {
            const database = openRequest.result;
            const readRequest = database
              .transaction("profiles", "readonly")
              .objectStore("profiles")
              .getAll();
            readRequest.onerror = () => reject(readRequest.error);
            readRequest.onsuccess = () => {
              const profiles = readRequest.result as Array<{
                pinAttempts: { failures: number; lockedUntil: string | null };
              }>;
              database.close();
              const attempts = profiles[0]?.pinAttempts;
              if (attempts) resolve(attempts);
              else reject(new Error("Profile lockout state was not persisted"));
            };
          };
        },
      ),
  );
  expect(persistedAttempts.failures).toBe(5);
  expect(persistedAttempts.lockedUntil).not.toBeNull();
  await expect(page.locator("#pin-feedback")).toContainText(/زمان باقی‌مانده/u);
  await expectNoSevereAxe(page);
  await page.clock.fastForward(30_100);
  await pinInput.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("١٢٣٤");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/home$/u, { timeout: 20_000 });
  await expect(
    page.getByRole("heading", { name: "سلام پلنگ کنجکاو!" }),
  ).toBeVisible();
  await expect(page.getByText("امتیاز تجربه")).toBeVisible();
  await expectNoSevereAxe(page);

  const cookies = await context.cookies();
  const session = cookies.find((cookie) => cookie.name === "gc_session");
  expect(session).toBeDefined();
  expect(session).toMatchObject({
    httpOnly: true,
    secure: false,
    sameSite: "Lax",
  });
  expect(session?.expires).toBeGreaterThan(
    Date.now() / 1000 + 6 * 24 * 60 * 60,
  );
  expect(sessionBodies.length).toBeGreaterThan(0);
  for (const body of sessionBodies) {
    expect(body).toEqual({ profileId: expect.any(String) });
  }

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "سلام پلنگ کنجکاو!" }),
  ).toBeVisible();
  await context.clearCookies();
  await page.goto("/home");
  await expect(page).toHaveURL(/\/login\?next=%2Fhome/u);

  await page.goto("/login/student");
  await page.getByRole("button", { name: "دانش‌آموزم" }).click();
  await page.getByLabel("پین چهاررقمی", { exact: true }).fill("1234");
  await page.getByRole("button", { name: "ادامه" }).click();
  await expect(page).toHaveURL(/\/home$/u, { timeout: 20_000 });
  await page.getByRole("button", { name: "تعویض پروفایل" }).click();
  await expect(page).toHaveURL(/\/login\/student$/u);
  await page.getByRole("button", { name: "حذف پروفایل" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await expectNoSevereAxe(page);
  await page.getByRole("button", { name: "بله، حذف کن" }).click();
  await expect(page.getByText("هنوز پروفایلی ساخته نشده است.")).toBeVisible();

  await page.goto("/login");
  await page.getByRole("link", { name: /معلمم/u }).click();
  await expect(page).toHaveURL(/\/teacher\/login$/u);
  await expect(page.getByRole("heading", { name: "ورود معلم" })).toBeVisible();
  await expectNoSevereAxe(page);
});

test("a profile without a PIN enters directly", async ({ page }) => {
  await page.goto("/profile/new");
  await expectNoSevereAxe(page);
  await page.getByRole("button", { name: "ادامه" }).click();
  await page.getByRole("button", { name: "ادامه" }).click();
  await page.getByRole("button", { name: "ادامه" }).click();
  await expectNoSevereAxe(page);
  await page.getByRole("button", { name: "بدون پین ادامه بده" }).click();
  await expect(
    page.getByRole("heading", { name: "پروفایل آماده است!" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "رفتن به فهرست پروفایل‌ها" }).click();
  await expect(page.locator(".profile-name")).toHaveCount(1);
  await page.getByRole("button", { name: "دانش‌آموزم" }).click();
  await expect(page).toHaveURL(/\/home$/u, { timeout: 20_000 });
  await expectNoSevereAxe(page);
});
