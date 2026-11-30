import { expect, test, type Page } from "@playwright/test";
import { NODES } from "../src/graph/data";
import { orderedPosition } from "../src/graph/scene";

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

// How many nodes have a dot at their place in the ordered, layered graph: all of them once the
// graph has ordered itself, few or none while it is loose.
const nodesInOrder = (page: Page) =>
  page.locator("canvas[data-constellation]").evaluate((el, points) => {
    const canvas = el as HTMLCanvasElement;
    const ctx = canvas.getContext("2d");
    const ratio = canvas.width / window.innerWidth;
    return points.filter(({ x, y }) => {
      const cx = Math.round(x * window.innerWidth * ratio);
      const cy = Math.round(y * window.innerHeight * ratio);
      const span = Math.max(1, Math.round(ratio));
      const data = ctx?.getImageData(cx - span, cy - span, span * 2 + 1, span * 2 + 1).data;
      for (let i = 3; i < (data?.length ?? 0); i += 4) if (data?.[i]) return true;
      return false;
    }).length;
  }, NODES.map(orderedPosition));

test("scrolling orders the graph: at the end every node sits on its layer", async ({ page }) => {
  await page.goto("/");
  await expect.poll(() => inkedPixels(page)).toBeGreaterThan(0);
  expect(await nodesInOrder(page)).toBeLessThan(NODES.length);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => nodesInOrder(page)).toBe(NODES.length);
});

// The canvas as an image: any pixel that moves changes it.
const snapshot = (page: Page) =>
  page
    .locator("canvas[data-constellation]")
    .evaluate((el) => (el as HTMLCanvasElement).toDataURL());

test("the reduced variant draws the complete graph, its nodes hold still on scroll and it ignores the pointer", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect.poll(() => inkedPixels(page)).toBeGreaterThan(0);
  expect(await nodesInOrder(page)).toBe(NODES.length);
  // Scrolling moves the page's text over the graph, and the labels are cleared where text now
  // sits (so text keeps its contrast); the graph itself does not move.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  expect(await nodesInOrder(page)).toBe(NODES.length);
  const drawn = await snapshot(page);
  await page.mouse.move(40, 40);
  await page.mouse.move(900, 500, { steps: 10 });
  await page.waitForTimeout(400);
  expect(await snapshot(page)).toBe(drawn);
});
