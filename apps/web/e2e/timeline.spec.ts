import { expect, test } from "@playwright/test";

// The config disables JavaScript for every spec: the line and the dots must not need it.
const EMPLOYERS = 5;

async function layout(page: import("@playwright/test").Page) {
  await page.goto("/");
  const list = page.locator("#timeline ol");
  const box = await list.boundingBox();
  if (!box) throw new Error("the timeline list is not rendered");
  const cards = await page.locator("#timeline article").evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right };
    }),
  );
  const nodes = await page.locator("#timeline .node").evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { centre: r.left + r.width / 2, width: r.width, height: r.height };
    }),
  );
  const line = await list.evaluate((el) => {
    const s = getComputedStyle(el, "::before");
    const r = el.getBoundingClientRect();
    return {
      content: s.content,
      width: parseFloat(s.width),
      height: parseFloat(s.height),
      centre: r.left + parseFloat(s.left) + parseFloat(s.width) / 2,
    };
  });
  return { box, cards, nodes, line };
}

test.describe("desktop width", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("cards alternate left and right of a centre line, with a node dot on it per role", async ({
    page,
  }) => {
    const { cards, nodes, line } = await layout(page);
    expect(cards).toHaveLength(EMPLOYERS);
    expect(nodes).toHaveLength(EMPLOYERS);
    expect(line.content).not.toBe("none");
    expect(line.height).toBeGreaterThan(100);
    cards.forEach((card, i) => {
      if (i % 2 === 0) expect(card.right).toBeLessThanOrEqual(line.centre);
      else expect(card.left).toBeGreaterThanOrEqual(line.centre);
    });
    for (const node of nodes) {
      expect(Math.abs(node.centre - line.centre)).toBeLessThanOrEqual(1.5);
      expect(node.width).toBeGreaterThan(0);
    }
  });
});

test.describe("360 px wide", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("the entries show in a single column", async ({ page }) => {
    const { cards, line } = await layout(page);
    expect(cards).toHaveLength(EMPLOYERS);
    const lefts = new Set(cards.map((c) => Math.round(c.left)));
    const rights = new Set(cards.map((c) => Math.round(c.right)));
    expect(lefts.size).toBe(1);
    expect(rights.size).toBe(1);
    expect(cards[0].left).toBeGreaterThan(line.centre);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test("with JavaScript off the full timeline and its line are visible", async ({ page }) => {
  await page.goto("/");
  const entries = page.locator("#timeline article");
  await expect(entries).toHaveCount(EMPLOYERS);
  for (const article of await entries.all()) await expect(article).toBeVisible();
  const line = await page
    .locator("#timeline ol")
    .evaluate((el) => getComputedStyle(el, "::before").content);
  expect(line).not.toBe("none");
  await expect(page.getByRole("heading", { level: 2, name: "Experience" })).toBeVisible();
});
