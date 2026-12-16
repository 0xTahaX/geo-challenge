import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const MAP_ASSET = "**/maps/countries-110m.json";
const browserDiagnostics = new WeakMap<Page, string[]>();

test.beforeEach(({ page }) => {
  const diagnostics: string[] = [];
  browserDiagnostics.set(page, diagnostics);
  page.on("pageerror", (error) =>
    diagnostics.push(`pageerror: ${error.stack}`),
  );
  page.on("console", (message) => {
    if (message.type() === "error")
      diagnostics.push(`console: ${message.text()}`);
  });
  page.on("requestfailed", (request) => {
    diagnostics.push(
      `requestfailed: ${request.url()} ${request.failure()?.errorText ?? ""}`,
    );
  });
});

async function expectMapReady(page: Page) {
  const iranFeature = page.locator('path[data-country-id="IR"]');
  const iranButton = page.getByRole("button", { name: "ایران" });
  const alert = page.getByRole("alert");
  let lastState = "loading";
  try {
    await expect
      .poll(
        async () => {
          if ((await iranFeature.count()) > 0) return (lastState = "ready");
          const error = await alert.getAttribute("data-map-error");
          lastState = error ? `load-error: ${error}` : "loading";
          return lastState;
        },
        { timeout: 15_000 },
      )
      .toBe("ready");
  } catch (cause) {
    const body = await page
      .locator("body")
      .innerText()
      .catch(() => "<unavailable>");
    const diagnostics = browserDiagnostics.get(page)?.join("\\n") || "none";
    throw new Error(
      `Map not ready (${lastState}); page text: ${body}; browser diagnostics: ${diagnostics}`,
      { cause },
    );
  }
  await expect(iranFeature).toBeVisible();
  await expect(iranButton).toBeVisible();
}

test("renders only the DRAFT inclusion-list geometries and selects by pointer", async ({
  page,
}) => {
  await page.goto("/map");
  await expectMapReady(page);
  const mapSvg = page.locator('svg[id$="-svg"]');
  await expect(mapSvg.locator("path")).toHaveCount(174);
  await expect(mapSvg.locator("path:not([data-map-id])")).toHaveCount(0);

  const iran = page.getByRole("button", { name: "ایران" });
  const defaultFill = await iran.evaluate(
    (element) => getComputedStyle(element).fill,
  );
  await iran.hover();
  await expect
    .poll(() => iran.evaluate((element) => getComputedStyle(element).fill))
    .not.toBe(defaultFill);

  await iran.click();
  await expect(iran).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status").last()).toContainText(
    "انتخاب‌شده: ایران",
  );
});

test("supports keyboard focus and keyboard country selection", async ({
  page,
}) => {
  await page.goto("/map");
  await expectMapReady(page);

  const iran = page.getByRole("button", { name: "ایران" });
  await iran.focus();
  await expect(iran).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(iran).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Space");
  await expect(page.getByRole("status").last()).toContainText(
    "انتخاب‌شده: ایران",
  );
});

test("supports zoom controls and pointer panning", async ({ page }) => {
  await page.goto("/map");
  await expectMapReady(page);

  const mapGroup = page.locator("svg g").first();
  const initialTransform = await mapGroup.getAttribute("transform");
  await page.getByRole("button", { name: "بزرگ‌نمایی نقشه" }).click();
  const zoomedTransform = await mapGroup.getAttribute("transform");
  expect(zoomedTransform).not.toBe(initialTransform);

  const map = page.locator('svg[id$="-svg"]');
  const bounds = await map.boundingBox();
  expect(bounds).not.toBeNull();
  if (!bounds) return;

  const startX = bounds.x + bounds.width / 2;
  const startY = bounds.y + bounds.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 80, startY + 60, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(() => mapGroup.getAttribute("transform"))
    .not.toBe(zoomedTransform);
});

test("announces loading until the local map asset is available", async ({
  page,
}) => {
  let releaseAsset: (() => void) | undefined;
  const assetGate = new Promise<void>((resolve) => {
    releaseAsset = resolve;
  });
  await page.route(MAP_ASSET, async (route) => {
    await assetGate;
    await route.continue();
  });

  const navigation = page.goto("/map");
  await expect(page.getByRole("status")).toContainText(
    "نقشهٔ محلی در حال بارگذاری است",
  );
  releaseAsset?.();
  await navigation;
  await expectMapReady(page);
});

test("shows a map load error and retries successfully", async ({ page }) => {
  let attempts = 0;
  await page.route(MAP_ASSET, async (route) => {
    attempts += 1;
    if (attempts <= 2) {
      await route.fulfill({
        status: 503,
        headers: { "cache-control": "no-store" },
        body: "temporarily unavailable",
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/map");
  await expect
    .poll(() => attempts, { timeout: 15_000 })
    .toBeGreaterThanOrEqual(2);
  const mapError = page.locator("[data-map-error]");
  await expect(mapError).toContainText(
    "نقشه بارگذاری نشد. لطفاً دوباره تلاش کنید.",
    { timeout: 15_000 },
  );
  await expect(mapError).toHaveAttribute("data-map-error", /HTTP 503/);
  await mapError.getByRole("button", { name: "تلاش دوباره" }).click();
  await expectMapReady(page);
  expect(attempts).toBeGreaterThanOrEqual(2);
});

test("has no serious or critical axe accessibility violations on the map page", async ({
  page,
}) => {
  await page.goto("/map");
  await expectMapReady(page);

  const results = await new AxeBuilder({ page }).analyze();
  const severeViolations = results.violations.filter(
    (violation) =>
      violation.impact === "serious" || violation.impact === "critical",
  );
  expect(
    severeViolations.map(({ id, impact, help, nodes }) => ({
      id,
      impact,
      help,
      targets: nodes.map((node) => node.target),
    })),
  ).toEqual([]);
});
