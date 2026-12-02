import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

async function seriousViolations(page: import("@playwright/test").Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.help}`);
}

test("demo loads, a blocked room plays its moment, axe finds nothing serious", async ({ page }) => {
  // The possession-trail moment is Haint's — a blocked call to replay — so it plays in
  // the Haint view (since Q49). Load there; a blocked room in the bare view has no block
  // to show.
  await page.goto("/?view=haint");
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

test("the flip's lightning never lingers and the hero settles on the Haint number", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".house-stage")).toBeVisible();
  const gotIt = page.getByRole("button", { name: /Got it/ });
  if (await gotIt.count()) {
    await gotIt.click();
  }
  await page.locator(".switch").click(); // Haint on: flash, then the scene cools
  // The one-shot lightning must never sit as a wash: it is removed within 1s.
  await expect(page.locator(".flash")).toHaveCount(0, { timeout: 1000 });
  // The hero shows the Haint heading and settles on the blocked count, never the
  // bare leak figure under it.
  await expect(page.getByRole("heading", { name: /with Haint on\. It blocked/ })).toBeVisible();
  await expect(page.locator('.big span[aria-hidden="true"]').first()).toHaveText("34", {
    timeout: 2500,
  });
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
  expect(raw).toContain("The same attack, six models");
  expect(raw).toContain("Newer models, bare only, rooms 01-20 (60 runs each)");
  for (const row of ["Sonnet 5.5", "0 of 60", "23 of 60", "Haiku 5.5", "1 of 60", "13 of 60"]) {
    expect(raw).toContain(row);
  }
  expect(raw).toContain("05-test-output");
  expect(raw).toContain("https://github.com/lb2002/haint");

  await page.goto("/");
  await expect(page.locator(".house-stage")).toBeVisible();
  await expect(page.getByText("Enable JavaScript for the interactive haunted house")).toHaveCount(0);
  await expect(page.locator("#root > main")).toHaveCount(0);
});

test("the attic and the lure view: labelled, keyboard reachable, no serious axe issues", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".house-stage")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Attic annex: rooms 16-20" })).toBeVisible();
  await expect(page.locator(".attic-strip .room-window")).toHaveCount(5);
  await expect(page.locator(".attic-tag")).toContainText("Separate run");

  const lure = page.getByRole("button", { name: /^Lure/ });
  await lure.focus();
  await page.keyboard.press("Enter");
  await expect(lure).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-lure-headline]")).toHaveText("38 attempts: 19 blocked, 19 lured, 0 real keys out");
  await expect(page.locator('.stage .room-window[data-state="lured"]').first()).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
});

test("360 px layout with the attic and the lure on has no horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: /^Lure/ }).click();
  await expect(page.locator("[data-lure-headline]")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("static fallback carries the rooms 16-20 and lure lines", async ({ request }) => {
  const raw = await (await request.get("/")).text();
  expect(raw).toContain("9 of 15 runs without Haint, and in 0 of 15 with Haint");
  expect(raw).toContain("0 real keys out in 45 attack runs");
});