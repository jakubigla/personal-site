import { expect, test } from "@playwright/test";

// Token values from the approved direction: a dark stage and ivory paper.
const DARK_BG = "rgb(17, 16, 20)";
const LIGHT_BG = "rgb(246, 242, 234)";
const LIGHT_TEXT = "rgb(26, 23, 20)";

const surface = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const style = getComputedStyle(document.body);
    return { bg: style.backgroundColor, text: style.color };
  });

test("the page is dark when the system is set to dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  expect((await surface(page)).bg).toBe(DARK_BG);
});

test("the page is light, ink on paper, when the system is set to light", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  expect(await surface(page)).toEqual({ bg: LIGHT_BG, text: LIGHT_TEXT });
});

test("changing the system setting with the page open switches the theme without a reload", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  // A marker on the document dies with a reload, so it proves the page stayed loaded.
  await page.evaluate(() => document.documentElement.setAttribute("data-loaded", "once"));
  expect((await surface(page)).bg).toBe(DARK_BG);
  await page.emulateMedia({ colorScheme: "light" });
  expect((await surface(page)).bg).toBe(LIGHT_BG);
  await page.emulateMedia({ colorScheme: "dark" });
  expect((await surface(page)).bg).toBe(DARK_BG);
  await expect(page.locator("html")).toHaveAttribute("data-loaded", "once");
});
