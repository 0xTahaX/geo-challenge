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
  await expect(page.getByRole("link", { name: "شروع مرحله" })).toHaveCount(1);
  await expect(page.locator(".wallet-grid dd").first()).toHaveText("۰");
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
  await expect(page.locator(".level-card")).toHaveCount(2);
  await expectNoSevereAxe(page);
  await page.reload();
  await expect(page.locator(".level-card")).toHaveCount(2);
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
  await expect(page.locator(".level-card")).toHaveCount(2);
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
  const demoLink = page.getByRole("link", { name: "شروع دموی داستانی" });
  await expect(demoLink).toBeVisible();
  await expectNoSevereAxe(page);

  await demoLink.click();
  await expect(page).toHaveURL(/\/demo$/u);
  await expect(
    page.getByText(
      "دموی داستانی: همهٔ سرزمین‌ها و اطلاعات ساختگی‌اند؛ پیشرفت و پاداش‌های بازی در همین پروفایل ذخیره می‌شوند.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "شروع مرحله", exact: true }),
  ).toHaveCount(1);
  await expectNoSevereAxe(page);
  await page.getByRole("link", { name: "شروع مرحله", exact: true }).click();
  await expect(page).toHaveURL(/\/demo\/play\/level-clouds$/u);
  await expect(page.getByText("نسخهٔ آزمایشی: محتوای ساختگی")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "چالش ۱ از ۶" }),
  ).toBeVisible();
  await expectNoSevereAxe(page);
  const challengeCoverage = await completeLevelLearningAnswers(page);
  expect(challengeCoverage.mapPlacements).toBeGreaterThan(0);
  expect(challengeCoverage.answerChoices).toBeGreaterThan(0);
  await page.getByRole("link", { name: "بازگشت به فهرست مرحله‌ها" }).click();
  await expect(page).toHaveURL(/\/demo$/u);
  await expect(page.locator(".journey-node-available")).toHaveCount(1);
  await expect(page.locator(".journey-node-completed")).toHaveCount(1);

  await page.goto("/practice");
  await expect(
    page.getByRole("heading", { name: "تمرین نقشهٔ خیالی" }),
  ).toBeVisible();
  await expect(
    page.getByRole("group", { name: "نقشهٔ داستانی سرزمین‌های خیالی" }),
  ).toBeVisible();
  await expectNoSevereAxe(page);
});

async function completeCurrentLevel(page: Page) {
  let actions = 0;
  while (
    !(await page.getByRole("heading", { name: "مرحله تمام شد!" }).count()) &&
    actions < 16
  ) {
    const next = page.getByRole("button", { name: "ادامه", exact: true });
    if (await next.count()) {
      await next.click();
      continue;
    }
    const choices = page.locator(".choice-option input[type=radio]");
    await expect(choices.first()).toBeVisible();
    await choices.first().check();
    await page.getByRole("button", { name: "ثبت پاسخ" }).click();
    actions += 1;
  }
  await expect(
    page.getByRole("heading", { name: "مرحله تمام شد!" }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("پیشرفت ذخیره شد.")).toBeVisible({
    timeout: 20_000,
  });
  await expectNoSevereAxe(page);
}

test("rewards persist to the protected passport across local-day advances", async ({
  page,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_CONTENT_MODE === "verified",
    "fictional fixture rewards are hidden in verified mode",
  );
  await page.clock.install({ time: new Date("2026-12-16T21:30:00") });
  await createAndEnterProfile(page);
  await page.getByRole("link", { name: "گذرنامهٔ دستاوردها" }).click();
  await expect(
    page.getByRole("heading", { name: "گذرنامهٔ سفر" }),
  ).toBeVisible();
  await expect(page.getByText("شب‌زنده‌دار")).toHaveCount(0);
  await expectNoSevereAxe(page);
  await page.getByRole("link", { name: "بازگشت به خانه" }).click();

  for (const [date, expectedStreak] of [
    ["2026-12-16T21:30:00", "۱"],
    ["2026-12-17T12:00:00", "۲"],
    ["2026-12-18T12:00:00", "۳"],
    ["2026-12-20T12:00:00", "۱"],
  ] as const) {
    await page.clock.setFixedTime(new Date(date));
    await page.getByRole("link", { name: "شروع مرحله" }).first().click();
    await completeCurrentLevel(page);
    await page.getByRole("link", { name: "بازگشت به فهرست مرحله‌ها" }).click();
    await expect(page.locator(".streak-grid dd").first()).toHaveText(
      expectedStreak,
    );
    await expectNoSevereAxe(page);
    await page.reload();
  }

  await page.getByRole("link", { name: "گذرنامهٔ دستاوردها" }).click();
  await expect(page.getByText("شب‌زنده‌دار")).toBeVisible();
  await expect(page.getByText("گام نخست")).toBeVisible();
  await expect(page.getByText("پیوسته")).toBeVisible();
  await expectNoSevereAxe(page);
  await page.reload();
  await expect(page.getByText("شب‌زنده‌دار")).toBeVisible();
});

test("passport redirects visitors without a student session", async ({
  page,
}) => {
  await page.goto("/passport");
  await expect(page).toHaveURL(/\/login$/u, { timeout: 20_000 });
});

async function seedRewardsFixture(page: Page, xp: number) {
  await page.evaluate(
    async ({ xp }) => {
      const sessionResponse = await fetch("/api/session", {
        cache: "no-store",
      });
      const identity = (await sessionResponse.json()) as { profileId: string };
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("geo-challenge-v1");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const now = Date.now();
      const timestamp = new Date(now).toISOString();
      const transaction = db.transaction(
        ["stats", "wallets", "itemStates"],
        "readwrite",
      );
      transaction.objectStore("stats").put({
        profileId: identity.profileId,
        schemaVersion: 1,
        updatedAt: timestamp,
        completedLevels: 0,
        answersTotal: 94,
        answersCorrect: 90,
        bestCorrectRun: 9,
        correctRunCurrent: 4,
        noHintLevels: 4,
        successfulDueReviews: 99,
        streakCurrent: 29,
        streakBest: 29,
        lastActiveDay: "2026-12-15",
      });
      transaction.objectStore("wallets").put({
        id: `fixture-wallet-${identity.profileId}`,
        profileId: identity.profileId,
        xp,
        coins: 0,
        createdAt: timestamp,
        updatedAt: timestamp,
        schemaVersion: 1,
      });
      const skills = [
        "locate",
        "identify",
        "capital-to-country",
        "country-to-capital",
      ];
      for (let number = 1; number <= 12; number += 1) {
        const entityId = `fixture-entity-${number}`;
        for (const skill of skills) {
          const key = { entityId, skill };
          const state = {
            key,
            box: 1,
            dueAt: 0,
            correctStreak: 1,
            lapses: 0,
            lastSeenAt: 0,
            updatedAt: 0,
            schemaVersion: 1,
          };
          transaction.objectStore("itemStates").put({
            id: `fixture-state-${number}-${skill}`,
            profileId: identity.profileId,
            itemKeyId: JSON.stringify([entityId, skill]),
            state,
            createdAt: new Date(0).toISOString(),
            updatedAt: new Date(0).toISOString(),
            schemaVersion: 1,
          });
        }
      }
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      db.close();
    },
    { xp },
  );
}

async function setFixtureWalletXp(page: Page, xp: number) {
  await page.evaluate(
    async ({ xp }) => {
      const sessionResponse = await fetch("/api/session", {
        cache: "no-store",
      });
      const identity = (await sessionResponse.json()) as { profileId: string };
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("geo-challenge-v1");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const transaction = db.transaction("wallets", "readwrite");
      const store = transaction.objectStore("wallets");
      const request = store.get(identity.profileId);
      request.onsuccess = () =>
        store.put({
          ...request.result,
          xp,
          updatedAt: new Date().toISOString(),
        });
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      db.close();
    },
    { xp },
  );
}

async function completeLevelLearningAnswers(page: Page) {
  let actions = 0;
  let mapPlacements = 0;
  let answerChoices = 0;
  while (
    !(await page.getByRole("heading", { name: "مرحله تمام شد!" }).count()) &&
    actions < 16
  ) {
    const feedback = page.locator(".answer-feedback");
    if (await feedback.count()) {
      await page.getByRole("button", { name: "ادامه", exact: true }).click();
      continue;
    }
    const prompt = await page
      .locator('section[aria-label="چالش مرحله"] .body-copy')
      .innerText();
    const locatedName = prompt.match(/^کدام گزینه سرزمین «(.+)» است؟$/u)?.[1];
    const capitalNumber = prompt.match(/پایتخت آزمایشی (\d+)/u)?.[1];
    const countryNumber = prompt.match(/کشور آزمایشی (\d+)/u)?.[1];
    const expectedLabel = locatedName
      ? locatedName
      : prompt.startsWith("پایتخت ساختگی") && countryNumber
        ? `پایتخت آزمایشی ${countryNumber}`
        : capitalNumber
          ? `کشور آزمایشی ${capitalNumber}`
          : (() => {
              throw new Error(`Unknown fictional fixture prompt: ${prompt}`);
            })();
    const mapTiles = page.locator(".fictional-practice-map [role=button]");
    if (await mapTiles.count()) {
      mapPlacements += 1;
      await page
        .getByRole("button", { name: `سرزمین ساختگی ${expectedLabel}` })
        .click();
    } else {
      const options = page.locator(".choice-option");
      if (await options.count()) {
        answerChoices += 1;
        await options
          .filter({ hasText: expectedLabel })
          .first()
          .locator("input[type=radio]")
          .check();
      } else {
        await page.getByLabel("پاسخ").fill(expectedLabel);
      }
    }
    await page.getByRole("button", { name: "ثبت پاسخ" }).click();
    actions += 1;
  }
  await expect(
    page.getByRole("heading", { name: "مرحله تمام شد!" }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("پیشرفت ذخیره شد.")).toBeVisible({
    timeout: 20_000,
  });
  await expectNoSevereAxe(page);
  return { mapPlacements, answerChoices };
}

test("fixture gameplay unlocks the complete achievement catalog and every title", async ({
  page,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_CONTENT_MODE === "verified",
    "fictional fixture rewards are hidden in verified mode",
  );
  test.setTimeout(240_000);
  await page.clock.install({ time: new Date("2026-12-16T21:30:00") });
  await createAndEnterProfile(page);
  await page.getByRole("link", { name: "گذرنامهٔ دستاوردها" }).click();
  await expect(page.getByText("شب‌زنده‌دار")).toHaveCount(0);
  await expectNoSevereAxe(page);
  await page.getByRole("link", { name: "بازگشت به خانه" }).click();
  await seedRewardsFixture(page, 99);

  const xpBeforeTitles = [99, 299, 699, 1499];
  const upgradedTitles = ["کاوشگر", "ناخدا", "نقشه‌خوان", "جهان‌گرد"];
  for (let attempt = 0; attempt < upgradedTitles.length; attempt += 1) {
    const day = new Date(Date.UTC(2026, 11, 16 + attempt * 36, 21, 30));
    await page.clock.setFixedTime(day);
    if (attempt < xpBeforeTitles.length)
      await setFixtureWalletXp(page, xpBeforeTitles[attempt]!);
    await page.getByRole("link", { name: "شروع مرحله" }).first().click();
    await completeLevelLearningAnswers(page);
    if (attempt < upgradedTitles.length) {
      await expect(
        page.getByText(`عنوان تازه: ${upgradedTitles[attempt]}`),
      ).toBeVisible();
    }
    await page.getByRole("link", { name: "بازگشت به فهرست مرحله‌ها" }).click();
    await page.getByRole("link", { name: "گذرنامهٔ دستاوردها" }).click();
    if (attempt < upgradedTitles.length - 1)
      await page.getByRole("link", { name: "بازگشت به خانه" }).click();
  }
  await expect(page.locator(".achievement-tile.is-unlocked")).toHaveCount(9);
  await expect(page.getByText("شب‌زنده‌دار")).toBeVisible();
  await expectNoSevereAxe(page);
  await page.reload();
  await expect(page.locator(".achievement-tile.is-unlocked")).toHaveCount(9);
});

test("fictional journey unlocks the next route node after a completed level", async ({
  page,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_CONTENT_MODE === "verified",
    "fictional fixture journey is hidden in verified mode",
  );
  await createAndEnterProfile(page);
  const journeyNodes = page.locator(".journey-node");
  await expect(journeyNodes).toHaveCount(2);
  await expect(journeyNodes.nth(0)).toHaveClass(/journey-node-available/u);
  await expect(journeyNodes.nth(1)).toHaveClass(/journey-node-locked/u);
  await expect(
    journeyNodes.nth(1).getByRole("link", { name: "شروع مرحله" }),
  ).toHaveCount(0);
  await expectNoSevereAxe(page);
  await page.goto("/play/level-lanterns");
  await expect(
    page.getByRole("heading", { name: "این مرحله هنوز باز نشده است." }),
  ).toBeVisible();
  await expectNoSevereAxe(page);
  await page.getByRole("link", { name: "بازگشت به فهرست مرحله‌ها" }).click();

  await activateByKeyboard(
    page,
    page.getByRole("link", { name: "شروع مرحله" }).first(),
  );
  await completeLevelLearningAnswers(page);
  await expect(page.locator(".result-stars")).toContainText("★★★");
  await page.getByRole("link", { name: "بازگشت به فهرست مرحله‌ها" }).click();
  await expect(journeyNodes.nth(0)).toHaveClass(/journey-node-completed/u);
  await expect(journeyNodes.nth(1)).toHaveClass(/journey-node-available/u);
  await expect(
    journeyNodes.nth(1).getByRole("link", { name: "شروع مرحله" }),
  ).toBeVisible();
  await expectNoSevereAxe(page);
  await page.reload();
  await expect(page.locator(".journey-node").nth(1)).toHaveClass(
    /journey-node-available/u,
  );
});

async function readFictionalLocateStateCount(page: Page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/session", { cache: "no-store" });
    const identity = (await response.json()) as { profileId: string };
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("geo-challenge-v1");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction("itemStates", "readonly");
    const request = transaction.objectStore("itemStates").getAll();
    const records = await new Promise<unknown[]>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result as unknown[]);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return records.filter((value) => {
      if (typeof value !== "object" || value === null) return false;
      const record = value as {
        profileId?: unknown;
        state?: { key?: { skill?: unknown }; box?: unknown };
      };
      return (
        record.profileId === identity.profileId &&
        record.state?.key?.skill === "locate" &&
        typeof record.state.box === "number" &&
        record.state.box > 0
      );
    }).length;
  });
}

test("fictional map practice answers, saves locate review, and survives reload", async ({
  page,
}) => {
  await createAndEnterProfile(page);
  if (process.env.NEXT_PUBLIC_CONTENT_MODE === "verified") {
    await page.getByRole("link", { name: "شروع دموی داستانی" }).click();
    await expect(page).toHaveURL(/\/demo$/u);
  }
  await page.getByRole("link", { name: "تمرین نقشه" }).click();
  await expect(
    page.getByRole("heading", { name: "تمرین نقشهٔ خیالی" }),
  ).toBeVisible();
  await expectNoSevereAxe(page);

  for (let question = 0; question < 6; question += 1) {
    const prompt = await page.locator(".practice-prompt").innerText();
    const targetName = prompt.match(/«(.+)»/u)?.[1];
    if (!targetName)
      throw new Error(`Cannot read fictional map prompt: ${prompt}`);
    const target = page.getByRole("button", {
      name: `سرزمین ساختگی ${targetName}`,
      exact: true,
    });
    if (question === 0) {
      await target.focus();
      await page.keyboard.press("Enter");
    } else {
      await target.click();
    }
    await expect(
      page.getByText("آفرین! جایگاه را درست پیدا کردی."),
    ).toBeVisible();
    await expectNoSevereAxe(page);
    await page.getByRole("button", { name: "پرسش بعدی" }).click();
  }

  await expect(
    page.getByRole("heading", { name: "تمرین به پایان رسید" }),
  ).toBeVisible();
  await expect(
    page.getByText("تمرین ذخیره شد و مرور جایگاه‌ها به‌روز شد."),
  ).toBeVisible();
  await expect(page.getByText("پاسخ درست: ۶ از ۶")).toBeVisible();
  const savedBeforeReload = await readFictionalLocateStateCount(page);
  expect(savedBeforeReload).toBe(6);
  await expectNoSevereAxe(page);
  await page.reload();
  await expect(page.locator(".practice-prompt")).toBeVisible();
  await expect(await readFictionalLocateStateCount(page)).toBe(
    savedBeforeReload,
  );
  await expectNoSevereAxe(page);
});

test("fictional demo and map practice require a student session", async ({
  page,
}) => {
  await page.goto("/demo");
  await expect(page).toHaveURL(/\/login$/u, { timeout: 20_000 });
  await page.goto("/practice");
  await expect(page).toHaveURL(/\/login$/u, { timeout: 20_000 });
});
