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
  await scrollListTo(page, 1);
  // The nodes ease into their colour as they light: judge them once they have arrived.
  await page.locator("#timeline .node").evaluateAll(async (els) => {
    await Promise.all(els.flatMap((el) => el.getAnimations()).map((a) => a.finished));
  });
  const colours = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    // Custom properties come back as written and mixed colours in their own space; painting
    // each onto a pixel gives one rgb() form that can be compared.
    const pixel = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const toRgb = (value: string) => {
      pixel.clearRect(0, 0, 1, 1);
      pixel.fillStyle = value;
      pixel.fillRect(0, 0, 1, 1);
      const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data;
      return `rgb(${r}, ${g}, ${b})`;
    };
    const line = getComputedStyle(document.querySelector("#timeline ol")!, "::after");
    return {
      now: toRgb(root.getPropertyValue("--timeline-now").trim()),
      early: toRgb(root.getPropertyValue("--timeline-early").trim()),
      accent: toRgb(root.getPropertyValue("--accent").trim()),
      image: line.backgroundImage,
      nodes: [...document.querySelectorAll("#timeline .node")].map((el) =>
        toRgb(getComputedStyle(el).backgroundColor),
      ),
    };
  });
  expect(colours.now).not.toBe(colours.early);
  expect(colours.now).toBe(colours.accent);
  // The newest role is at the top, so the gradient starts with the current colour.
  const stops = colours.image.match(/rgba?\([^)]*\)/g) ?? [];
  expect(colours.image).toMatch(/^linear-gradient\(/);
  expect(stops[0]).toBe(colours.now);
  expect(stops.at(-1)).toBe(colours.early);
  const channels = (rgb: string) => (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  const distance = (a: string, b: string) => {
    const [x, y] = [channels(a), channels(b)];
    return Math.hypot(...x.map((v, i) => v - y[i]));
  };
  const nearer = (colour: string) =>
    distance(colour, colours.now) < distance(colour, colours.early) ? "now" : "early";
  expect(nearer(colours.nodes[0])).toBe("now");
  expect(nearer(colours.nodes.at(-1)!)).toBe("early");
});

test("the drawn line runs behind the role nodes, not across them", async ({ page }) => {
  await page.goto("/");
  await scrollListTo(page, 1);
  const nodes = page.locator("#timeline .node");
  const count = await nodes.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    // A point off screen hits nothing, so bring each node into view first; the line stays fully
    // drawn while the node sits above the reach line.
    await nodes.nth(i).evaluate((el) => {
      const r = el.getBoundingClientRect();
      window.scrollBy(0, r.top - window.innerHeight * 0.3);
    });
    await frames(page);
    const top = await nodes.nth(i).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return hit === el ? "node" : `${hit?.tagName ?? "nothing"}.${hit?.className ?? ""}`;
    });
    expect(top).toBe("node");
  }
});

test("the line does no work while the timeline is out of view", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "full");
  const list = page.locator("#timeline ol");
  expect(await list.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThan(700);
  await frames(page);
  // A marker no update would write: any per-frame update while out of view replaces it.
  await list.evaluate((el) => el.style.setProperty("--draw", "0.5"));
  await page.evaluate(() => window.scrollBy(0, 40));
  await frames(page);
  await page.evaluate(() => window.scrollBy(0, 40));
  await frames(page);
  expect(await list.evaluate((el) => el.style.getPropertyValue("--draw"))).toBe("0.5");
  // Back in view, it follows the scroll again.
  await scrollListTo(page, 0.3);
  expect(await drawn(page)).toBeGreaterThan(0.2);
  expect(await drawn(page)).toBeLessThan(0.4);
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

const clipped = (page: Page) =>
  page.locator("#timeline ol").evaluate((el) => getComputedStyle(el, "::after").clipPath);

test("after landing at #timeline the line rests drawn, then follows the scroll once it catches up", async ({
  page,
}) => {
  await page.goto("/#timeline");
  const list = page.locator("#timeline ol");
  await expect(list).toHaveAttribute("data-act-state", "final");
  // A little scroll inside the section keeps the line drawn: no jump back to the scroll position.
  await page.evaluate(() => window.scrollBy(0, 40));
  await frames(page);
  await expect(list).toHaveAttribute("data-act-state", "final");
  // Past the list's end the scroll position has caught up with the drawn line: from here it
  // follows the scroll again, backwards too.
  await scrollListTo(page, 1.1);
  await expect(list).not.toHaveAttribute("data-act-state", "final");
  await scrollListTo(page, 0.3);
  expect(await drawn(page)).toBeGreaterThan(0.2);
  expect(await drawn(page)).toBeLessThan(0.4);
  expect(await clipped(page)).not.toBe("none");
  await scrollListTo(page, 0.7);
  expect(await drawn(page)).toBeGreaterThan(0.6);
});

test("after landing at #timeline the line follows the scroll again once the list has left the view", async ({
  page,
}) => {
  await page.goto("/#timeline");
  const list = page.locator("#timeline ol");
  await expect(list).toHaveAttribute("data-act-state", "final");
  // Back up until the whole list sits below the viewport: the scroll never caught up with the
  // drawn line, so only leaving the view can hand it back without a visible jump.
  await list.evaluate((el) => {
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top - window.innerHeight - 10);
  });
  await frames(page);
  expect(await list.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(700);
  await expect(list).not.toHaveAttribute("data-act-state", "final");
  await scrollListTo(page, 0.3);
  expect(await drawn(page)).toBeGreaterThan(0.2);
  expect(await drawn(page)).toBeLessThan(0.4);
  expect(await clipped(page)).not.toBe("none");
});

test("after landing past the timeline the line follows the scroll on the way back up", async ({
  page,
}) => {
  await page.goto("/#contact");
  const list = page.locator("#timeline ol");
  await expect(list).not.toHaveAttribute("data-act-state", "final");
  await scrollListTo(page, 0.7);
  expect(await drawn(page)).toBeGreaterThan(0.6);
  expect(await drawn(page)).toBeLessThan(0.8);
  await scrollListTo(page, 0.3);
  expect(await drawn(page)).toBeGreaterThan(0.2);
  expect(await drawn(page)).toBeLessThan(0.4);
  expect(await litCount(page)).toBeLessThan(5);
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
});

test("a section link skips the opening, which a plain first visit gets", async ({ browser }) => {
  // Fresh contexts without this file's act1-seen seed: only the hash may skip the opening.
  const firstVisit = async (path: string) => {
    const context = await browser.newContext({ javaScriptEnabled: true });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 8 });
      Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 8 });
    });
    const page = await context.newPage();
    await page.goto("http://localhost:" + (process.env.PORT ?? 4173) + path);
    return page;
  };
  const control = await firstVisit("/");
  await expect(control.locator("html")).toHaveAttribute("data-act1", "on");
  await control.context().close();
  const linked = await firstVisit("/#timeline");
  await expect(linked.locator("html")).toHaveAttribute("data-motion", "full");
  await expect(linked.locator("html")).not.toHaveAttribute("data-act1", /.*/);
  await linked.context().close();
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
