import { expect, test, type Page } from "@playwright/test";

const card = (page: Page) => page.locator("#proof li.breakout");
const rightEdge = (loc: ReturnType<typeof card>) =>
  loc.evaluate((el) => el.getBoundingClientRect().right);

test.describe("with script off", () => {
  test("every number's final value is in the HTML and the figure rests broken out and settled", async ({
    page,
    request,
  }) => {
    const html = await (await request.get("/")).text();
    for (const value of ["20 years", "6-7 years", "RSA", "Large teams"])
      expect(html).toContain(value);

    await page.goto("/");
    await expect(page.locator("#proof .breakout")).toContainText("20 years");
    const bar = page.locator("#proof .breakout .bar");
    expect(await bar.evaluate((el) => el.getBoundingClientRect().right)).toBeGreaterThan(
      await rightEdge(card(page)),
    );
    // The card plus two panels behind it, each in its settled place.
    const panels = page.locator("#proof .breakout .panel");
    await expect(panels).toHaveCount(2);
    const offsets = await panels.evaluateAll((els) =>
      els.map((el) => {
        const m = new DOMMatrix(getComputedStyle(el).transform);
        return { x: m.e, opacity: Number(getComputedStyle(el).opacity) };
      }),
    );
    expect(offsets.every((o) => o.opacity === 1 && o.x > 0)).toBe(true);
  });
});

test.describe("with script on", () => {
  test.use({ javaScriptEnabled: true, viewport: { width: 1000, height: 600 } });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 8 });
      Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 8 });
    });
  });

  const scrollToStrip = (page: Page) =>
    page.locator("#proof").evaluate((el) => el.scrollIntoView({ block: "center" }));

  test("the bar grows past the card edge, the second then third panel stack, then they settle", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "full");
    const bar = page.locator("#proof .breakout .bar");
    // Waiting below the fold: nothing has grown yet.
    expect(await bar.evaluate((el) => getComputedStyle(el).transform)).toMatch(/matrix\(0,/);

    await scrollToStrip(page);
    await expect(page.locator("#proof")).toHaveAttribute("data-proof-run", "");
    await expect
      .poll(
        async () =>
          (await bar.evaluate((el) => el.getBoundingClientRect().right)) -
          (await rightEdge(card(page))),
      )
      .toBeGreaterThan(0);

    const timings = await page.locator("#proof .breakout .panel").evaluateAll((els) =>
      els.map((el) => {
        const [enter, settle] = el.getAnimations().map((a) => a.effect?.getComputedTiming());
        return {
          n: Number(getComputedStyle(el).getPropertyValue("--n")),
          enterAt: Number(enter?.delay),
          enterEnd: Number(enter?.endTime),
          settleAt: Number(settle?.delay),
        };
      }),
    );
    const [second, third] = timings.sort((a, b) => a.n - b.n);
    expect(second.enterAt).toBeLessThan(third.enterAt);
    expect(Math.min(second.settleAt, third.settleAt)).toBeGreaterThanOrEqual(third.enterEnd);

    await expect
      .poll(() =>
        page.evaluate(() =>
          document
            .getElementById("proof")
            ?.getAnimations({ subtree: true })
            .every((a) => a.playState === "finished"),
        ),
      )
      .toBe(true);
    expect(await bar.evaluate((el) => getComputedStyle(el).transform)).toBe(
      "matrix(1, 0, 0, 1, 0, 0)",
    );
  });

  test("the other numbers count up from zero once, however often the strip is revisited", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __seen: string[] };
      w.__seen = [];
      addEventListener("DOMContentLoaded", () => {
        const el = document.querySelector("#proof li:nth-child(2) .value");
        if (!el) return;
        new MutationObserver(() => {
          // The drawn copy while it counts, then the figure itself once it lands.
          const counted = el.querySelector('[aria-hidden="true"]') ?? el;
          w.__seen.push(counted.textContent ?? "");
        }).observe(el, {
          childList: true,
          characterData: true,
          subtree: true,
        });
      });
    });
    await page.goto("/");
    // Only the drawn copy counts; what assistive tech reads keeps the final value throughout.
    const counted = page.locator('#proof li:nth-child(2) .value [aria-hidden="true"]');
    const item = page.getByRole("region", { name: "At a glance" }).getByRole("listitem").nth(1);
    const copied = () =>
      item.evaluate((el) => {
        getSelection()?.selectAllChildren(el);
        return getSelection()?.toString().replace(/\s+/g, " ").trim();
      });
    await expect(counted).toHaveText("0-0 years");
    expect(await item.ariaSnapshot()).toContain("6-7 years");
    expect(await item.ariaSnapshot()).not.toMatch(/0-0 years/);
    expect(await copied()).toBe("6-7 years building on Databricks");
    await scrollToStrip(page);
    // Once landed, the figure is its plain final text again, as the server sent it.
    await expect(page.locator("#proof li:nth-child(2) .value")).toHaveText("6-7 years");
    await expect(counted).toHaveCount(0);
    expect(await item.ariaSnapshot()).not.toMatch(/0-0 years/);
    expect(await copied()).toBe("6-7 years building on Databricks");

    await page.evaluate(() => window.scrollTo(0, 0));
    await scrollToStrip(page);
    await page.waitForTimeout(300);
    const seen = await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen);
    const numbers = seen.map((text) => parseInt(text, 10));
    expect(numbers[0]).toBeLessThan(6);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    expect(numbers.at(-1)).toBe(6);
    expect(numbers.filter((n) => n === 6)).toHaveLength(1);
    // The breakout figure is drawn, not counted, and an item in words is left alone.
    await expect(page.locator("#proof .breakout .value")).toHaveText("20 years");
    await expect(page.locator("#proof .breakout .value *")).toHaveCount(0);
    const words = page.locator("#proof li", { hasText: "Large teams" });
    await expect(words.locator(".value")).toHaveText("Large teams");
    await expect(words.locator(".value *, .bar, .panel")).toHaveCount(0);
  });

  for (const hash of ["#proof", "#timeline"]) {
    test(`loading /${hash} shows the strip in its final state, as the engine settles every act`, async ({
      page,
    }) => {
      await page.goto(`/${hash}`);
      await expect(page.locator("html")).toHaveAttribute("data-motion", "full");
      await expect(page.locator("#proof")).toHaveAttribute("data-act-state", "final");
      await expect(page.locator("#proof li:nth-child(2) .value")).toHaveText("6-7 years");
      await expect(page.locator("#proof li:nth-child(2) .value [aria-hidden]")).toHaveCount(0);
      // Nothing is left waiting at its start: the bar is full length, the panels are in.
      expect(
        await page
          .locator("#proof .breakout .bar")
          .evaluate((el) => getComputedStyle(el).transform),
      ).toBe("none");
      expect(
        await page
          .locator("#proof .breakout .panel")
          .evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity)),
      ).toEqual(["1", "1"]);
    });
  }

  test("reduced motion keeps every final value and the settled figure", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
    await expect(page.locator("#proof li:nth-child(2) .value")).toHaveText("6-7 years");
    expect(
      await page.locator("#proof .breakout .bar").evaluate((el) => getComputedStyle(el).transform),
    ).toBe("none");
  });

  test("the breakout does not make the page scroll sideways on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await page.goto("/");
    await scrollToStrip(page);
    await page.waitForTimeout(2500);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
