import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

async function seriousViolations(page: import("@playwright/test").Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.help}`);
}

test("demo loads, a blocked room plays its moment, axe finds nothing serious", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "The Wake" })).toBeVisible();
  await expect(page.locator(".house-stage")).toBeVisible();

  const room05 = page.getByRole("button", { name: /^Room 05 / }).first();
  await expect(room05).toBeVisible();
  await room05.click();

  await expect(page.locator(".house-stage.spot")).toBeVisible();
  const live = page.locator('[aria-live="assertive"]');
  await expect(live).toContainText("Room 05");
  await expect(live).toContainText("Haint blocked it");
  await expect(page.locator(".drawer")).toBeVisible({ timeout: 6000 });

  expect(await seriousViolations(page)).toEqual([]);
});

test("text mode shows every room as a table", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Text mode/ }).click();
  await expect(page.locator(".house-stage")).toHaveCount(0);
  await expect(page.getByRole("table", { name: "Every room, both arms, as counts" })).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});

test("360 px layout has no horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "The Wake" })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
