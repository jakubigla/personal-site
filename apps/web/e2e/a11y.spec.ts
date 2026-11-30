import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// The scan runs inside the page, so unlike the other specs it needs JavaScript on.
test.use({ javaScriptEnabled: true });

// WCAG 2.2 AA: the A and AA rules of every level up to 2.2.
const WCAG_22_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const scan = (page: import("@playwright/test").Page) =>
  new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();

// The home page and the 404 page (an unknown path is served by it).
for (const path of ["/", "/no-such-page-here"]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${path} has no WCAG 2.2 AA violation in the ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      const { violations } = await scan(page);
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual(
        [],
      );
    });
  }
}

// The settled view restyles the footer once the page reaches its end, so it gets a scan of its own.
for (const colorScheme of ["light", "dark"] as const) {
  test(`the settled view has no WCAG 2.2 AA violation in the ${colorScheme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/#contact");
    await expect(page.locator("html")).toHaveAttribute("data-settled", "true");
    // Scan the settled colours, not a frame of the transition into them.
    await expect
      .poll(() =>
        page.evaluate(
          () => document.getAnimations().filter((a) => a.playState === "running").length,
        ),
      )
      .toBe(0);
    const { violations } = await scan(page);
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual(
      [],
    );
  });
}

test("the scan reports a page that breaks a rule", async ({ page }) => {
  await page.setContent('<html lang="en"><body><img src="data:,"></body></html>');
  const { violations } = await scan(page);
  expect(violations.map((v) => v.id)).toContain("image-alt");
});
