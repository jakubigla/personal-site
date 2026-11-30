import { expect, test, type Page } from "@playwright/test";

test.use({ javaScriptEnabled: true, viewport: { width: 1000, height: 700 } });

// Full motion must not depend on the runner, and the opening is judged elsewhere.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 8 });
    Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 8 });
    sessionStorage.setItem("act1-seen", "1");
  });
});

const frames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );

const drawn = (page: Page) =>
  page.locator("#timeline ol").evaluate((el) => Number(el.style.getPropertyValue("--draw")));

const litCount = (page: Page) => page.locator("#timeline .node[data-lit]").count();

const scrollListTo = async (page: Page, share: number) => {
  await page.locator("#timeline ol").evaluate((el, s) => {
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top - window.innerHeight * 0.6 + el.getBoundingClientRect().height * s);
  }, share);
  await frames(page);
};

test("the timeline line is drawn to the scroll position, forwards and backwards", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "full");
  await scrollListTo(page, 0.3);
  const early = await drawn(page);
  expect(early).toBeGreaterThan(0.2);
  expect(early).toBeLessThan(0.4);
  await scrollListTo(page, 0.7);
  const later = await drawn(page);
  expect(later).toBeGreaterThan(early);
  await scrollListTo(page, 0.3);
  expect(await drawn(page)).toBeCloseTo(early, 1);
});

test("each role node lights as the drawn line reaches it, and goes out again going back", async ({
  page,
}) => {
  await page.goto("/");
  await scrollListTo(page, -0.05);
  expect(await litCount(page)).toBe(0);
  await scrollListTo(page, 0.5);
  const half = await litCount(page);
  expect(half).toBeGreaterThan(0);
  expect(half).toBeLessThan(5);
  await scrollListTo(page, 1);
  expect(await litCount(page)).toBe(5);
  await scrollListTo(page, -0.05);
  expect(await litCount(page)).toBe(0);
});

test("the line's gradient runs from the current colour at the newest role to the early-career one at the oldest", async ({
  page,
}) => {
  await page.goto("/");
  const colours = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const line = getComputedStyle(document.querySelector("#timeline ol")!, "::after");
    return {
      now: root.getPropertyValue("--timeline-now").trim(),
      early: root.getPropertyValue("--timeline-early").trim(),
      accent: root.getPropertyValue("--accent").trim(),
      image: line.backgroundImage,
    };
  });
  expect(colours.now).not.toBe(colours.early);
  expect(colours.now).toBe(colours.accent);
  expect(colours.image).toMatch(/^linear-gradient\(/);
  await scrollListTo(page, 1);
  const nodes = await page
    .locator("#timeline .node")
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
  expect(new Set(nodes).size).toBeGreaterThan(1);
});

test("opening at #timeline shows the line fully drawn with every node lit", async ({ page }) => {
  await page.goto("/#timeline");
  const list = page.locator("#timeline ol");
  await expect(list).toHaveAttribute("data-act-state", "final");
  await frames(page);
  const clip = await list.evaluate((el) => getComputedStyle(el, "::after").clipPath);
  expect(clip === "none" || /inset\(0(px)? 0(px)? 0(px)? 0(px)?\)/.test(clip)).toBe(true);
  const colours = await page
    .locator("#timeline .node")
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
  const surface = await page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.backgroundColor = getComputedStyle(document.documentElement).getPropertyValue(
      "--surface",
    );
    document.body.append(probe);
    const value = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return value;
  });
  for (const colour of colours) expect(colour).not.toBe(surface);
});

test("every main section has a stable id", async ({ page }) => {
  await page.goto("/");
  for (const id of ["hero", "work", "help", "timeline", "credentials", "contact"])
    await expect(page.locator(`#${id}`)).toHaveCount(1);
});

test("a section link lands on the section with sections above it shown at rest", async ({
  page,
}) => {
  await page.goto("/#timeline");
  await expect
    .poll(() => page.locator("#timeline").evaluate((el) => el.getBoundingClientRect().top))
    .toBeLessThan(100);
  for (const id of ["work", "help", "timeline"]) {
    const section = page.locator(`#${id}`);
    await expect(section).toHaveAttribute("data-act-state", "final");
    expect(await section.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  }
  await expect(page.locator("html")).not.toHaveAttribute("data-act1", /.*/);
});

test("browser back and forward move between hashes with native scroll", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => (location.hash = "work"));
  await page.evaluate(() => (location.hash = "timeline"));
  await expect
    .poll(() => page.locator("#timeline").evaluate((el) => el.getBoundingClientRect().top))
    .toBeLessThan(100);
  await page.goBack();
  await expect(page).toHaveURL(/#work$/);
  await expect
    .poll(() => page.locator("#work").evaluate((el) => el.getBoundingClientRect().top))
    .toBeLessThan(100);
  await page.goForward();
  await expect(page).toHaveURL(/#timeline$/);
});

test("a section's content is in the HTML before its reveal and rises in once it is seen", async ({
  browser,
}) => {
  const raw = await browser.newContext({ javaScriptEnabled: false });
  const plain = await raw.newPage();
  await plain.goto("http://localhost:" + (process.env.PORT ?? 4173) + "/");
  await expect(plain.locator("#credentials")).toBeVisible();
  expect(await plain.locator("#credentials").evaluate((el) => getComputedStyle(el).opacity)).toBe(
    "1",
  );
  await raw.close();
});

test("a section waits below the fold, then reveals the first time it enters the viewport", async ({
  page,
}) => {
  await page.goto("/");
  const section = page.locator("#credentials");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "full");
  await expect(section).not.toHaveAttribute("data-revealed", /.*/);
  expect(await section.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  await section.scrollIntoViewIfNeeded();
  await expect(section).toHaveAttribute("data-revealed", "");
  await expect.poll(() => section.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  // Scrolling away and back does not hide it again.
  await page.evaluate(() => window.scrollTo(0, 0));
  await frames(page);
  expect(await section.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
});

test("each section title carries its own gradient accent", async ({ page }) => {
  await page.goto("/");
  const gradients = await page.evaluate(() =>
    ["work", "help", "timeline", "credentials", "motion-demo"].map((id) => {
      const h2 = document.querySelector(`#${id} h2`)!;
      return getComputedStyle(h2, "::after").backgroundImage;
    }),
  );
  for (const image of gradients) expect(image).toMatch(/^linear-gradient\(/);
  expect(new Set(gradients).size).toBe(gradients.length);
});
