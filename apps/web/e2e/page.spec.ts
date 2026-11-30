import { expect, test } from "@playwright/test";

// The config disables JavaScript for every spec: the page must be complete without it.
test("the page reads top to bottom with JavaScript off", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Jakub Igla" })).toBeVisible();
  // Act 1's cover keeps a hidden copy of the headline to type; the one a reader sees is the hero's.
  await expect(
    page
      .locator("#hero")
      .getByText("Principal Data Platform Architect. Databricks Partner Champion."),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Selected work" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "How I can help" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Certifications" })).toBeVisible();
  await expect(page.getByText("RFP response that won a multi-million contract")).toBeVisible();
  // The hero repeats the LinkedIn link (design: secondary action), so scope to the footer.
  await expect(page.locator("#contact").getByRole("link", { name: "LinkedIn" })).toBeVisible();
  await expect(
    page.locator("#contact").getByRole("link", { name: "GitHub", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("This site sets no cookies")).toBeVisible();
  await expect(page.getByText("How this site was built")).toBeVisible();
  await expect(page.getByRole("link", { name: "See the code on GitHub" })).toHaveAttribute(
    "href",
    "https://github.com/jakubigla/personal-site",
  );
  await expect(page.getByRole("heading", { name: "How I deliver" })).toHaveCount(0);
});

test.describe("on a 360x800 phone", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("the name, headline, champion status and primary call to action fit the first screen", async ({
    page,
  }) => {
    await page.goto("/");
    const hero = page.locator("#hero");
    for (const selector of ["h1", ".headline", ".champion", ".button.primary"]) {
      // Measured at the top of the page, before any scroll: the bottom edge in viewport pixels.
      const bottom = await hero
        .locator(selector)
        .evaluate((el) => el.getBoundingClientRect().bottom);
      expect(bottom, selector).toBeLessThanOrEqual(800);
    }
  });
});

test("the CV link downloads a PDF", async ({ page, request }) => {
  await page.goto("/");
  const link = page.locator("#contact").getByRole("link", { name: "CV (PDF)" });
  await expect(link).toBeVisible();
  const response = await request.get((await link.getAttribute("href")) ?? "");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
  expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
});

test("every motion act renders in its final state with JavaScript off", async ({ page }) => {
  await page.goto("/");
  const acts = page.locator("[data-act]");
  expect(await acts.count()).toBeGreaterThan(0);
  for (const act of await acts.all()) {
    await expect(act).toBeVisible();
    expect(await act.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    expect(await act.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
  }
  await expect(
    page.getByRole("heading", { name: "One scroll position, one calm statement." }),
  ).toBeVisible();
});
