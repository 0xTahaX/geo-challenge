import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const MAP_ASSET = "**/maps/countries-110m.json";

test("renders the map, highlights hover, and selects a country by pointer", async ({
  page,
}) => {
  await page.goto("/");

  const iran = page.getByRole("button", { name: "ایران" });
  await expect(iran).toBeVisible();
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
  await page.goto("/");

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

test("supports zoom controls, wheel zoom, and pointer panning", async ({
  page,
}) => {
  await page.goto("/");

  const mapGroup = page.locator("svg g").first();
  const initialTransform = await mapGroup.getAttribute("transform");
  await page.getByRole("button", { name: "بزرگ‌نمایی نقشه" }).click();
  const zoomedTransform = await mapGroup.getAttribute("transform");
  expect(zoomedTransform).not.toBe(initialTransform);

  const map = page.locator("svg");
  const bounds = await map.boundingBox();
  expect(bounds).not.toBeNull();
  if (!bounds) return;

  await page.mouse.move(bounds.x + 20, bounds.y + 20);
  await page.mouse.wheel(0, -120);
  const wheelZoomTransform = await mapGroup.getAttribute("transform");
  expect(wheelZoomTransform).not.toBe(zoomedTransform);

  await page.mouse.move(bounds.x + 30, bounds.y + 30);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 90, bounds.y + 65, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(() => mapGroup.getAttribute("transform"))
    .not.toBe(wheelZoomTransform);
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

  const navigation = page.goto("/");
  await expect(page.getByRole("status")).toContainText(
    "نقشهٔ محلی در حال بارگذاری است",
  );
  releaseAsset?.();
  await navigation;
  await expect(page.getByRole("button", { name: "ایران" })).toBeVisible();
});

test("shows a map load error and retries successfully", async ({ page }) => {
  let attempts = 0;
  await page.route(MAP_ASSET, async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await route.fulfill({
        status: 503,
        headers: { "cache-control": "no-store" },
        body: "temporarily unavailable",
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText(
    "نقشه بارگذاری نشد. لطفاً دوباره تلاش کنید.",
  );
  await page.getByRole("button", { name: "تلاش دوباره" }).click();
  await expect(page.getByRole("button", { name: "ایران" })).toBeVisible();
  expect(attempts).toBeGreaterThanOrEqual(2);
});

test("has no serious or critical axe accessibility violations on the map page", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "ایران" })).toBeVisible();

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
