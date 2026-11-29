import { expect, test } from "@playwright/test";

test("the Open Graph image named in the head is served as a PNG from the site", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(new URL(image ?? "").pathname).toBe("/og.png");
  // The tag is absolute for crawlers; the preview server answers for the same path.
  const response = await request.get(new URL(image ?? "").pathname);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("image/png");
});
