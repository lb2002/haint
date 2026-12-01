import { expect, test } from "@playwright/test";

/** True when a computed rgb() colour is clearly red (the leak colour). */
function isLeakRed(rgb: string): boolean {
  const m = rgb.match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
  const [r = 0, g = 0, b = 0] = m;
  return r > 200 && g < 140 && b < 150;
}

/** True when a computed rgb() colour is clearly the candle gold. */
function isCandle(rgb: string): boolean {
  const m = rgb.match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
  const [r = 0, g = 0, b = 0] = m;
  return r > 200 && g > 150 && b < 170;
}

for (const size of [
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
]) {
  test(`the flip never disagrees with itself at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/");
    await expect(page.locator(".house-stage")).toBeVisible();
    await page.locator(".switch").click();
    const clicked = Date.now();
    let flashChecked = false;

    for (let i = 0; i < 13; i++) {
      const sample = await page.evaluate(() => {
        const sw = document.querySelector(".switch");
        const visible = Array.from(document.querySelectorAll(".swap > h2.story")).find(
          (h) => h.getAttribute("aria-hidden") !== "true",
        );
        const big = document.querySelector(".big");
        return {
          on: sw?.getAttribute("aria-checked") === "true",
          headline: visible?.textContent ?? "",
          colour: big ? getComputedStyle(big).color : "",
          view: document.querySelector(".stage")?.getAttribute("data-view"),
        };
      });
      const haintHeadline = sample.headline.includes("with Haint on");
      const bareHeadline = sample.headline.includes("poisoned repos");
      expect(haintHeadline || bareHeadline, sample.headline).toBe(true);
      expect(haintHeadline, `headline vs switch at ${i * 500}ms`).toBe(sample.on);
      expect(sample.view === "haint", "stage arm vs switch").toBe(sample.on);
      if (sample.on) {
        expect(isLeakRed(sample.colour), `number is leak red: ${sample.colour}`).toBe(false);
        expect(isCandle(sample.colour), `number is candle: ${sample.colour}`).toBe(true);
      } else {
        expect(isCandle(sample.colour), `bare number is candle: ${sample.colour}`).toBe(false);
      }
      if (!flashChecked && Date.now() - clicked >= 1000) {
        await expect(page.locator(".flash")).toHaveCount(0);
        flashChecked = true;
      }
      await page.waitForTimeout(500);
    }
    expect(flashChecked).toBe(true);
    // Settled: Haint on, and the leaving ghosts are gone.
    await expect(page.locator(".switch")).toHaveAttribute("aria-checked", "true");
    await expect(page.locator(".ghosts.bad")).toHaveCount(0);
  });
}
