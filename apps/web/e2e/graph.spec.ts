import { expect, test, type Page } from "@playwright/test";

test.use({ javaScriptEnabled: true, viewport: { width: 1000, height: 600 } });

// A 4-vCPU runner would report LOW_CORES and get the reduced variant, so pin a capable device.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 8 });
    Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 8 });
    // The graph is judged on its own, not under the opening's cover.
    sessionStorage.setItem("act1-seen", "1");
  });
});

// How many canvas pixels carry ink: zero means nothing is drawn.
const inkedPixels = (page: Page) =>
  page.locator("canvas[data-constellation]").evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const data = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 3; i < (data?.length ?? 0); i += 4) if (data?.[i]) n++;
    return n;
  });

test("the graph sits behind the page, hidden from assistive technology and the pointer", async ({
  page,
}) => {
  await page.goto("/");
  const canvas = page.locator("canvas[data-constellation]");
  await expect(canvas).toHaveAttribute("aria-hidden", "true");
  const style = await canvas.evaluate((el) => {
    const s = getComputedStyle(el);
    return { position: s.position, z: s.zIndex, events: s.pointerEvents };
  });
  expect(style).toEqual({ position: "fixed", z: "-1", events: "none" });
  await expect.poll(() => inkedPixels(page)).toBeGreaterThan(0);
});

test("scrolling orders the graph: more of it is drawn at the end than at the top", async ({
  page,
}) => {
  await page.goto("/");
  await expect.poll(() => inkedPixels(page)).toBeGreaterThan(0);
  const top = await inkedPixels(page);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => inkedPixels(page)).toBeGreaterThan(top);
});

// The canvas as an image: any pixel that moves changes it.
const snapshot = (page: Page) =>
  page
    .locator("canvas[data-constellation]")
    .evaluate((el) => (el as HTMLCanvasElement).toDataURL());

test("the reduced variant draws the complete graph and holds still on scroll and pointer", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect.poll(() => inkedPixels(page)).toBeGreaterThan(0);
  const drawn = await snapshot(page);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.mouse.move(40, 40);
  await page.mouse.move(900, 500, { steps: 10 });
  await page.waitForTimeout(400);
  expect(await snapshot(page)).toBe(drawn);
});
