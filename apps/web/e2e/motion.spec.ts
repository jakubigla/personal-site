import { expect, test, type Page } from "@playwright/test";

// Unlike the no-JavaScript specs, these drive the engine, so script is on.
test.use({ javaScriptEnabled: true, viewport: { width: 1000, height: 600 } });

const acts = (page: Page) => page.locator("[data-act]");
const opacityOf = (page: Page, index: number) =>
  acts(page)
    .nth(index)
    .evaluate((el) => Number(getComputedStyle(el).opacity));

// A browser without native scroll-driven animation, so the observer and frame loop take over.
const withoutNativeTimeline = (page: Page) =>
  page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = ((q: string, v?: string) =>
      /animation-timeline/.test(q)
        ? false
        : v === undefined
          ? supports(q)
          : supports(q, v)) as typeof CSS.supports;
  });

const lastIndex = async (page: Page) => (await acts(page).count()) - 1;

for (const native of [true, false]) {
  test(`the demo animates with scroll progress ${native ? "with" : "without"} native timelines`, async ({
    page,
  }) => {
    if (!native) await withoutNativeTimeline(page);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "full");
    await expect(page.locator("html")).toHaveAttribute("data-driver", native ? "native" : "js");
    const last = await lastIndex(page);
    expect(last).toBeGreaterThanOrEqual(0);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => opacityOf(page, last)).toBeLessThan(0.5);

    await acts(page).nth(last).scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 800));
    await expect.poll(() => opacityOf(page, last)).toBe(1);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => opacityOf(page, last)).toBeLessThan(0.5);
  });
}

test("prefers-reduced-motion shows final states with no transitions or animation", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
  for (let i = 0; i <= (await lastIndex(page)); i++) {
    const style = await acts(page)
      .nth(i)
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          opacity: s.opacity,
          transform: s.transform,
          name: s.animationName,
          dur: s.transitionDuration,
        };
      });
    expect(style.opacity).toBe("1");
    expect(style.transform).toBe("none");
    expect(style.name).toBe("none");
    expect(parseFloat(style.dur)).toBe(0);
  }
});

for (const [name, init] of [
  ["few cores", () => Object.defineProperty(navigator, "hardwareConcurrency", { value: 2 })],
  ["little memory", () => Object.defineProperty(navigator, "deviceMemory", { value: 1 })],
] as const) {
  test(`a device with ${name} gets the reduced variant`, async ({ page }) => {
    await page.addInitScript(init);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    expect(await opacityOf(page, await lastIndex(page))).toBe(1);
  });
}

test("a frame time over budget for a second switches to the reduced variant", async ({ page }) => {
  await withoutNativeTimeline(page);
  // Frames arrive 60 ms apart however fast the machine is.
  await page.addInitScript(() => {
    let t = 0;
    window.requestAnimationFrame = (cb) =>
      window.setTimeout(() => cb((t += 60)), 5) as unknown as number;
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced", { timeout: 10_000 });
});

test("a section hash lands on that section with its act in the final state", async ({ page }) => {
  await page.goto("/#motion-demo");
  const section = page.locator("#motion-demo");
  const lastAct = acts(page).last();
  await expect
    .poll(() => section.evaluate((el) => el.getBoundingClientRect().top))
    .toBeLessThan(100);
  await expect(lastAct).toHaveAttribute("data-act-state", "final");
  expect(await opacityOf(page, await lastIndex(page))).toBe(1);
});

test("no animation callback runs while the tab is hidden", async ({ page }) => {
  await withoutNativeTimeline(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __frames: number };
    w.__frames = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) =>
      raf((t) => {
        w.__frames++;
        cb(t);
      });
  });
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => (window as never as { __frames: number }).__frames))
    .toBeGreaterThan(3);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const before = await page.evaluate(() => (window as never as { __frames: number }).__frames);
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => (window as never as { __frames: number }).__frames);
  // At most the one callback already queued when the tab went hidden.
  expect(after - before).toBeLessThanOrEqual(1);
});

test("the engine never prevents default scrolling", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __prevented: string[] };
    w.__prevented = [];
    const original = Event.prototype.preventDefault;
    Event.prototype.preventDefault = function (this: Event) {
      if (/wheel|touch|scroll|key|pointer/.test(this.type)) w.__prevented.push(this.type);
      return original.call(this);
    };
  });
  await page.goto("/");
  await page.mouse.move(300, 300);
  await page.mouse.wheel(0, 500);
  await page.keyboard.press("PageDown");
  await page.waitForTimeout(200);
  expect(
    await page.evaluate(() => (window as never as { __prevented: string[] }).__prevented),
  ).toEqual([]);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});
