import { expect, test } from "@playwright/test";

const UNKNOWN = "/no-such-page-here";

test("an unknown path answers HTTP 404", async ({ request }) => {
  const response = await request.get(UNKNOWN);
  expect(response.status()).toBe(404);
});

test("the 404 body is the custom page, in the site's look", async ({ page }) => {
  const response = await page.goto(UNKNOWN);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await expect(page.getByText("404", { exact: true })).toBeVisible();
  // The site's tokens drive the page: the stage colour and heading font, not browser defaults.
  const look = await page.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    font: getComputedStyle(document.querySelector("h1") as Element).fontFamily,
  }));
  expect(look.bg).not.toBe("rgba(0, 0, 0, 0)");
  expect(look.bg).not.toBe("rgb(255, 255, 255)");
  expect(look.font).toContain("Fraunces");
});

test("the 404 page links back to the main page", async ({ page }) => {
  await page.goto(UNKNOWN);
  const link = page.getByRole("link", { name: "Back to the main page" });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/");
  await link.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
});
