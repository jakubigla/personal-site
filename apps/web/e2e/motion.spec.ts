import { expect, test, type Page } from "@playwright/test";

// Unlike the no-JavaScript specs, these drive the engine, so script is on.
test.use({ javaScriptEnabled: true, viewport: { width: 1000, height: 600 } });

// Full-motion tests must not depend on the runner: a 4-vCPU runner reports LOW_CORES and would
// get the reduced variant, so pin a capable device as the low-power tests pin a weak one.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 8 });
    Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 8 });
    // The opening keeps the frame loop awake for its 4 s; these specs judge the engine without it.
    sessionStorage.setItem("act1-seen", "1");
  });
});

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

// Where the demo marker sits along its line: 0 at the start, 1 at the end.
const markerShare = (page: Page) =>
  page
    .locator("#motion-demo .marker")
    .evaluate(
      (el) => (el as HTMLElement).offsetLeft / (el.parentElement as HTMLElement).clientWidth,
    );

const countFrames = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __frames: number };
    w.__frames = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) =>
      raf((t) => {
        w.__frames++;
        cb(t);
      });
  });
const framesSoFar = (page: Page) =>
  page.evaluate(() => (window as never as { __frames: number }).__frames);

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
    await expect.poll(() => markerShare(page)).toBeLessThan(1);

    await acts(page).nth(last).scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 800));
    await expect.poll(() => opacityOf(page, last)).toBe(1);
    // Both drivers bring the marker to the same final place.
    await expect.poll(() => markerShare(page)).toBeCloseTo(1, 2);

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
  expect(await markerShare(page)).toBeCloseTo(1, 2);
});

for (const [name, init] of [
  [
    "few cores",
    () => Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 2 }),
  ],
  [
    "little memory",
    () => Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 1 }),
  ],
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
  await countFrames(page);
  await page.goto("/");
  await expect.poll(() => framesSoFar(page)).toBeGreaterThan(3);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const before = await framesSoFar(page);
  await page.waitForTimeout(300);
  const after = await framesSoFar(page);
  // At most the one callback already queued when the tab went hidden.
  expect(after - before).toBeLessThanOrEqual(1);
});

for (const native of [true, false]) {
  test(`the frame loop rests without input and wakes on scroll ${native ? "with" : "without"} native timelines`, async ({
    page,
  }) => {
    if (!native) await withoutNativeTimeline(page);
    await countFrames(page);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "full");
    await expect.poll(() => framesSoFar(page)).toBeGreaterThan(3);

    // About 2 s after the last input the loop stops queueing callbacks.
    await page.waitForTimeout(3000);
    const before = await framesSoFar(page);
    await page.waitForTimeout(500);
    expect((await framesSoFar(page)) - before).toBeLessThanOrEqual(1);

    await page.mouse.move(300, 300);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => framesSoFar(page)).toBeGreaterThan(before + 3);
  });
}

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

test("the Act 1 gate runs before paint: on for a first visit, off for reduced motion or a seen session", async ({
  page,
}) => {
  // A first visit: undo the mark the other specs set, once, so the reload below finds it again.
  await page.addInitScript(() => {
    if (sessionStorage.getItem("gate-spec")) return;
    sessionStorage.setItem("gate-spec", "1");
    sessionStorage.removeItem("act1-seen");
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-act1", "on");

  await page.evaluate(() => sessionStorage.setItem("act1-seen", "1"));
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-act1", /.*/);

  await page.evaluate(() => sessionStorage.clear());
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-act1", /.*/);
});
