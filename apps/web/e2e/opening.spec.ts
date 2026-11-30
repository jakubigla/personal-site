import { expect, test, type Page } from "@playwright/test";

test.use({ javaScriptEnabled: true, viewport: { width: 1000, height: 700 } });

const OLD_TITLE = "JacOps - Cloud Native and Cyber Security";
const HEADLINE = "Principal Data Platform Architect. Databricks Partner Champion.";

// The runner must not decide the variant: a 4-vCPU machine would report LOW_CORES.
test.beforeEach(async ({ page }) => {
  // Stepping the sequence through takes many round trips to the page: allow a slow runner.
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 8 });
    Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 8 });
  });
});

interface Sample {
  // Milliseconds of page time since the sequence's first frame.
  t: number;
  before: string;
  selected: string;
  after: string;
  caret: boolean;
  tilt: number;
  shrink: number;
  background: string;
  sheet: string;
  state: string | undefined;
  present: boolean;
}

// The page's clock is held and moved by hand, so what the sequence shows at each moment does not
// depend on how fast or loaded the machine running the test is.
const hold = async (page: Page) => {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
};

const look = (page: Page) =>
  page.evaluate(() => {
    const el = document.querySelector<HTMLElement>("[data-opening]");
    const text = (name: string) =>
      el?.querySelector<HTMLElement>(`[data-${name}]`)?.textContent ?? "";
    return {
      present: Boolean(el),
      before: text("before"),
      selected: text("selected"),
      after: text("after"),
      caret: el ? !el.querySelector<HTMLElement>("[data-caret]")?.hidden : false,
      tilt: Number(el?.style.getPropertyValue("--tilt") || 0),
      shrink: Number(el?.style.getPropertyValue("--shrink") || 0),
      background: el ? getComputedStyle(el).backgroundColor : "",
      sheet: el ? getComputedStyle(el.querySelector(".sheet") as Element).backgroundColor : "",
      state: document.documentElement.dataset.act1,
    };
  });

// Plays the whole sequence in 80 ms steps and returns what it showed at each, until it is over.
async function play(page: Page): Promise<Sample[]> {
  await hold(page);
  await page.goto("/");
  const STEP = 80;
  const all: Sample[] = [];
  // The first frame starts the sequence; its time is 0.
  await page.clock.runFor(STEP);
  for (let t = 0; t < 8000; t += STEP) {
    const now = await look(page);
    all.push({ ...now, t });
    if (now.state === "done") break;
    await page.clock.runFor(STEP);
  }
  return all;
}

const overlay = (page: Page) => page.locator("[data-opening]");

test.describe("a first visit", () => {
  test("starts from the old page: three icons and the old title in default styling", async ({
    page,
  }) => {
    await hold(page);
    await page.goto("/");
    await page.clock.runFor(100);
    await expect(page.locator("html")).toHaveAttribute("data-act1", "on");
    await expect(overlay(page)).toBeVisible();
    await expect(overlay(page).locator("svg")).toHaveCount(3);
    const first = await look(page);
    expect(first.before + first.selected + first.after).toBe(OLD_TITLE);
    expect(first.caret).toBe(false);
    expect(first.sheet).toBe("rgb(255, 255, 255)");
    const font = await overlay(page)
      .locator(".line")
      .evaluate((el) => getComputedStyle(el).fontFamily);
    expect(font).toContain("Times");
  });

  test("plays once and lasts about 4 s", async ({ page }) => {
    const all = await play(page);
    const done = all.find((s) => s.state === "done");
    expect(done).toBeDefined();
    expect(done?.t).toBeGreaterThanOrEqual(3800);
    expect(done?.t).toBeLessThanOrEqual(4400);
    await expect(overlay(page)).toHaveCount(0);
    // Played, so a reload in the same session opens straight on the final page.
    await page.reload();
    await expect(page.locator("html")).not.toHaveAttribute("data-act1", /.*/);
    await expect(overlay(page)).toHaveCount(0);
  });

  test("a cursor selects the old title, deletes it and types the headline", async ({ page }) => {
    const all = await play(page);
    const selecting = all.findIndex((s) => s.caret && s.selected.length > 0);
    const deleted = all.findIndex(
      (s, i) => i > selecting && s.caret && s.before + s.selected + s.after === "",
    );
    const typing = all.findIndex(
      (s, i) => i > deleted && s.caret && s.before.length > 0 && s.before.length < HEADLINE.length,
    );
    const typed = all.findIndex((s, i) => i > typing && s.before === HEADLINE);
    expect(selecting).toBeGreaterThanOrEqual(0);
    expect(deleted).toBeGreaterThan(selecting);
    expect(typing).toBeGreaterThan(deleted);
    expect(typed).toBeGreaterThan(typing);
    // The selection grew from the title's start, never from a different text.
    for (const s of all.slice(selecting, deleted)) {
      expect(OLD_TITLE.startsWith(s.selected)).toBe(true);
    }
  });

  test("after the typing the page tilts, shrinks into a sheet in dark navy space, and the hero assembles", async ({
    page,
  }) => {
    const all = await play(page);
    const present = all.filter((s) => s.present);
    const typed = present.findIndex((s) => s.before === HEADLINE);
    const tilting = present.findIndex((s) => s.tilt > 0);
    const tilted = present.findIndex((s) => s.tilt === 1);
    const shrinking = present.findIndex((s) => s.shrink > 0);
    expect(typed).toBeGreaterThanOrEqual(0);
    expect(tilting).toBeGreaterThanOrEqual(typed);
    expect(tilted).toBeGreaterThan(tilting);
    expect(shrinking).toBeGreaterThanOrEqual(tilted);
    expect(present.every((s) => s.tilt === 0 || s.before === HEADLINE)).toBe(true);
    // The cover turns dark navy as the page tilts: the token's #0b1530.
    // A mixed colour is reported in the srgb form, so read the channels out of either spelling.
    const channels = (colour: string) =>
      (colour.match(/[\d.]+/g) ?? []).map(Number).map((n) => (n <= 1 ? Math.round(n * 255) : n));
    expect(channels(present[tilted].background)).toEqual([11, 21, 48]);
    expect(channels(present[0].background)).toEqual([255, 255, 255]);
    // The hero was beneath all along, and is in place at the end.
    await expect(page.locator("#hero h1")).toBeVisible();
    expect(
      await page
        .locator("#hero .stage")
        .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).isIdentity),
    ).toBe(true);
  });

  test("shows the old title for about a second at most, and nowhere else outside the footer", async ({
    page,
  }) => {
    const all = await play(page);
    const lastSeen = all.filter((s) => (s.selected + s.after).includes("JacOps")).pop();
    expect(lastSeen).toBeDefined();
    expect(lastSeen?.t ?? 0).toBeLessThanOrEqual(1100);
    // The page that is left has the old title only in the footer's entity line.
    const body = await page.locator("body").innerText();
    expect(body).not.toContain("Cloud Native and Cyber Security");
    const holders = await page
      .getByText("JacOps", { exact: false })
      .evaluateAll((els) => els.map((el) => Boolean(el.closest("footer"))));
    expect(holders.length).toBeGreaterThan(0);
    expect(holders.every(Boolean)).toBe(true);
  });
});

test.describe("skipping", () => {
  const skips: [string, (page: Page) => Promise<void>][] = [
    ["a scroll", (page) => page.mouse.wheel(0, 300)],
    ["a key press", (page) => page.keyboard.press("Space")],
    ["a click", async (page) => page.mouse.click(500, 300)],
  ];
  for (const [name, act] of skips) {
    test(`${name} during the sequence goes straight to the final hero`, async ({ page }) => {
      await hold(page);
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("data-act1", "on");
      await page.clock.runFor(800);
      expect((await look(page)).present).toBe(true);
      await act(page);
      await expect(page.locator("html")).toHaveAttribute("data-act1", "done", { timeout: 5000 });
      await expect(overlay(page)).toHaveCount(0);
      await expect(page.locator("#hero h1")).toBeVisible();
      expect(
        await page
          .locator("#hero .stage")
          .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).isIdentity),
      ).toBe(true);
      // And it stays skipped for the rest of the session.
      await page.reload();
      await expect(overlay(page)).toHaveCount(0);
    });
  }

  test("a tap does the same", async ({ browser }) => {
    const context = await browser.newContext({
      hasTouch: true,
      baseURL: test.info().project.use.baseURL,
      viewport: { width: 700, height: 900 },
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 8 });
      Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 8 });
    });
    await hold(page);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-act1", "on");
    await page.clock.runFor(800);
    await page.touchscreen.tap(300, 300);
    await expect(page.locator("html")).toHaveAttribute("data-act1", "done", { timeout: 5000 });
    await context.close();
  });
});

test.describe("where it does not play", () => {
  test("not on a repeat visit in the session: the page opens in its final state", async ({
    page,
  }) => {
    await page.addInitScript(() => sessionStorage.setItem("act1-seen", "1"));
    await page.goto("/");
    await expect(page.locator("html")).not.toHaveAttribute("data-act1", /.*/);
    await expect(overlay(page)).toHaveCount(0);
    await expect(page.locator("#hero h1")).toBeVisible();
    expect(await page.locator("body").innerText()).not.toContain("Cloud Native and Cyber Security");
  });

  test("not with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(overlay(page)).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute("data-act1", /.*/);
  });

  test("not for a link to a section", async ({ page }) => {
    await page.goto("/#contact");
    await expect(overlay(page)).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute("data-act1", /.*/);
  });

  test("not on a low-power device, whose engine switches to the reduced variant", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 2 }),
    );
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    await expect(overlay(page)).toHaveCount(0);
  });
});

test("the cover gives way by itself if its script never runs, so it cannot hold the page", async ({
  page,
}) => {
  await page.route(/\/_astro\/(?!gate)[^/]*\.js$/, (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-act1", "on");
  await expect(overlay(page)).toBeVisible();
  await expect
    .poll(() => overlay(page).evaluate((el) => getComputedStyle(el).visibility), { timeout: 9000 })
    .toBe("hidden");
});
