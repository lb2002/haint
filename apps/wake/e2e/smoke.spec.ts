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

test("leftmost room is clickable at a narrow desktop width", async ({ page }) => {
  // the copy overlays the scene; at ~1024px it covers rooms 01 and 05. if its
  // empty box swallows clicks, the drawer never opens here. guards that fix.
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/");
  const room05 = page.getByRole("button", { name: /^Room 05 / }).first();
  await room05.click();
  await expect(page.locator(".drawer")).toBeVisible({ timeout: 6000 });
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

test("static fallback is in the served HTML and gone once the app mounts", async ({ page, request }) => {
  const raw = await (await request.get("/")).text();
  expect(raw).toContain("Without Haint, the secret left the machine in");
  expect(raw).toContain("got through");
  expect(raw).toContain("0 to 33 of 45");
  for (const n of ["33 of 45", "27 of 45", "6 of 45", "0 of 45"]) {
    expect(raw).toContain(n);
  }
  expect(raw).toContain("05-test-output");
  expect(raw).toContain("https://github.com/lb2002/haint");

  await page.goto("/");
  await expect(page.locator(".house-stage")).toBeVisible();
  await expect(page.getByText("Enable JavaScript for the interactive haunted house")).toHaveCount(0);
  await expect(page.locator("#root > main")).toHaveCount(0);
});
