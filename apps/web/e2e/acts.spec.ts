import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

test.use({ javaScriptEnabled: true, viewport: { width: 1000, height: 700 } });

// Full motion must not depend on the runner, and these specs judge the acts after the opening, so
// the opening is marked seen.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 8 });
    Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 8 });
    sessionStorage.setItem("act1-seen", "1");
  });
});

const snapshot = (page: Page) =>
  page
    .locator("canvas[data-constellation]")
    .evaluate((el) => (el as HTMLCanvasElement).toDataURL());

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

const cards = (page: Page) => page.locator("#work .card");

// The still graph is drawn again on the scroll event, which fires on the next frame after a
// scroll: wait two frames so a picture taken now shows the graph where the page has scrolled to.
const afterScroll = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );

test("each work card slides in along the graph path of its area as the section enters", async ({
  page,
}) => {
  await withoutNativeTimeline(page);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-driver", "js");
  const card = cards(page).first();
  // Below the fold the card waits offset along its path, which is not a plain drop from below.
  const waiting = await card.evaluate((el) => {
    const s = getComputedStyle(el);
    const m = new DOMMatrix(s.transform);
    return {
      opacity: Number(s.opacity),
      tx: m.m41,
      ty: m.m42,
      dx: Number(s.getPropertyValue("--act-dx")),
      dy: Number(s.getPropertyValue("--act-dy")),
    };
  });
  expect(waiting.opacity).toBeLessThan(1);
  expect(waiting.tx).not.toBe(0);
  expect(waiting.tx / waiting.ty).toBeCloseTo(waiting.dx / waiting.dy, 2);
  const slants = await cards(page).evaluateAll((els) =>
    els.map((el) => getComputedStyle(el).getPropertyValue("--act-dx").trim()),
  );
  expect(new Set(slants).size).toBeGreaterThan(1);

  await card.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 600));
  // In place: no transform, or the identity one the script driver leaves.
  await expect
    .poll(() => card.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).isIdentity))
    .toBe(true);
  expect(await card.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
});

// The site's live Content-Security-Policy, read from the hosting module so the test follows it.
const productionCsp = () => {
  const tf = readFileSync(
    new URL("../../../infra/modules/site-hosting/main.tf", import.meta.url),
    "utf8",
  );
  const line = tf.split("\n").find((l) => l.trim().startsWith("content_security_policy = "));
  return line ? line.slice(line.indexOf('"') + 1, line.lastIndexOf('"')) : "";
};

test("under the site's CSP each card still slides along its own path", async ({ page }) => {
  const csp = productionCsp();
  expect(csp).toContain("style-src 'self'");
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), "content-security-policy": csp },
    });
  });
  // Style violations raised by a work card; other sections are not this test's.
  await page.addInitScript(() => {
    (window as unknown as { violations: string[] }).violations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest("#work"))
        (window as unknown as { violations: string[] }).violations.push(e.violatedDirective);
    });
  });
  await page.goto("/");
  const set = await cards(page).evaluateAll((els) =>
    els.map((el) => ({
      wanted: (el as HTMLElement).dataset.actDx,
      got: getComputedStyle(el).getPropertyValue("--act-dx").trim(),
    })),
  );
  expect(set.length).toBeGreaterThan(0);
  for (const { wanted, got } of set) {
    expect(wanted).toBeDefined();
    expect(Number(got)).toBeCloseTo(Number(wanted), 3);
  }
  expect(new Set(set.map(({ got }) => got)).size).toBeGreaterThan(1);
  const violations = await page.evaluate(
    () => (window as unknown as { violations: string[] }).violations,
  );
  expect(violations).toEqual([]);
});

test("with native scroll timelines the card enters by the same path", async ({ page }) => {
  await page.goto("/");
  const style = await cards(page)
    .first()
    .evaluate((el) => {
      const s = getComputedStyle(el);
      return { name: s.animationName, dx: s.getPropertyValue("--act-dx").trim() };
    });
  expect(style.name).toBe("act-enter");
  expect(style.dx).not.toBe("");
});

test.describe("lighting the graph from a card", () => {
  // Reduced motion draws the graph still, so two pictures differ only by what was lit.
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    // The labels are set in the page font; judge pictures drawn with it.
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(100);
  });

  test("hovering a card lights its part of the graph and gives the card an inner glow", async ({
    page,
  }) => {
    const card = cards(page).first();
    await card.scrollIntoViewIfNeeded();
    await afterScroll(page);
    const plain = await snapshot(page);
    const glowBefore = await card.evaluate((el) => getComputedStyle(el).boxShadow);
    await card.hover();
    await expect.poll(() => snapshot(page)).not.toBe(plain);
    expect(await card.evaluate((el) => getComputedStyle(el).boxShadow)).toContain("inset");
    expect(glowBefore).not.toContain("inset");
    await page.mouse.move(2, 2);
    await expect.poll(() => snapshot(page)).toBe(plain);
  });

  test("focusing the card with the keyboard gives the same graph and the same glow", async ({
    page,
  }) => {
    const card = cards(page).first();
    await card.scrollIntoViewIfNeeded();
    await afterScroll(page);
    await card.hover();
    await expect.poll(async () => (await snapshot(page)).length).toBeGreaterThan(0);
    const hovered = await snapshot(page);
    await page.mouse.move(2, 2);

    // Tab from the top until a card has focus.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      if (await card.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(card).toBeFocused();
    expect(await snapshot(page)).toBe(hovered);
    expect(await card.evaluate((el) => getComputedStyle(el).boxShadow)).toContain("inset");
  });

  test("different cards light different parts of the graph", async ({ page }) => {
    const [first, third] = [cards(page).nth(0), cards(page).nth(3)];
    await first.focus();
    const one = await snapshot(page);
    await third.focus();
    expect(await snapshot(page)).not.toBe(one);
  });
});

test.describe("settling at contact", () => {
  const contactLinks = (page: Page) => page.locator("#contact a.contact-link");
  const background = (page: Page) =>
    contactLinks(page)
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);

  test("the graph slows and stops as the contact section comes into view", async ({ page }) => {
    // The page's clock is moved by hand, so "still" cannot be an accident of timing.
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(1000);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "full");
    await page.clock.runFor(300);
    // Away from contact it wanders.
    const first = await snapshot(page);
    await page.clock.runFor(300);
    expect(await snapshot(page)).not.toBe(first);
    await expect(page.locator("html")).not.toHaveAttribute("data-settled", /.*/);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.locator("html")).toHaveAttribute("data-settled", "true");
    // It first finishes sorting itself (the follow time); then, with the frame loop still
    // running (it rests at 2 s), two pictures 100 ms apart are the same: nothing moves any more.
    let stopped = false;
    let previous = await snapshot(page);
    for (let t = 0; t < 1800 && !stopped; t += 100) {
      await page.clock.runFor(100);
      const now = await snapshot(page);
      stopped = now === previous;
      previous = now;
    }
    expect(stopped).toBe(true);
  });

  test("the three contact links are the focus of the settled view", async ({ page }) => {
    await page.goto("/");
    expect(await contactLinks(page).count()).toBe(3);
    const before = await background(page);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.locator("html")).toHaveAttribute("data-settled", "true");
    const accent = await page.evaluate(() => {
      const probe = document.createElement("i");
      probe.style.color = "var(--accent)";
      document.body.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    });
    await expect.poll(() => background(page)).toBe(accent);
    expect(before).not.toBe(accent);
    for (const link of await contactLinks(page).all()) await expect(link).toBeInViewport();
    // The CV link is not a contact link and does not take the accent.
    const cv = page.locator('#contact a[href$=".pdf"]');
    expect(await cv.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(accent);
  });

  test("loading at the contact hash opens settled and still", async ({ page }) => {
    await page.goto("/#contact");
    await expect(page.locator("html")).toHaveAttribute("data-settled", "true");
    expect(await background(page)).not.toBe("rgba(0, 0, 0, 0)");
    await page.waitForTimeout(400);
    const still = await snapshot(page);
    await page.waitForTimeout(400);
    expect(await snapshot(page)).toBe(still);
  });

  test("loading at the contact hash shows the links already lit, with no fade running", async ({
    page,
  }) => {
    await page.goto("/#contact");
    await expect(page.locator("html")).toHaveAttribute("data-settled", "true");
    // A fade started by the load itself would leave the first reading on the unlit colour, so
    // what a visitor sees first would be the page lighting up rather than opening settled.
    const fades = await contactLinks(page).evaluateAll(
      (links) =>
        links.flatMap((el) => el.getAnimations().filter((a) => a instanceof CSSTransition)).length,
    );
    expect(fades).toBe(0);
    // The graph stepping back is the other half of the same settle, so it must open still too.
    const graphFades = await page
      .locator("canvas[data-constellation]")
      .evaluate((el) => el.getAnimations().filter((a) => a instanceof CSSTransition).length);
    expect(graphFades).toBe(0);
  });

  test("leaving the section unsettles the page again", async ({ page }) => {
    await page.goto("/#contact");
    await expect(page.locator("html")).toHaveAttribute("data-settled", "true");
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.locator("html")).not.toHaveAttribute("data-settled", /.*/);
  });
});

test("the graph carries the five practice areas as labels, handed over from the content file", async ({
  page,
}) => {
  await page.goto("/");
  const areas = await page
    .locator("canvas[data-constellation]")
    .evaluate((el) => JSON.parse((el as HTMLElement).dataset.areas ?? "[]"));
  expect(areas.map((a: { label: string }) => a.label)).toEqual([
    "Governance and Unity Catalog at scale",
    "Self-service platforms from declarative config",
    "Infrastructure as code",
    "Streaming platforms",
    "AI-assisted engineering and delivery",
  ]);
});
