import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

// The budgets only mean what they say if lhci judges the typical run: its default takes the best
// of the runs, so a page that misses most of the time still passes.
const config = createRequire(import.meta.url)("../lighthouserc.cjs");

describe("Lighthouse CI config", () => {
  it("judges the budgets on the median run, not the best one", () => {
    expect(config.ci.collect.numberOfRuns).toBeGreaterThanOrEqual(3);
    expect(config.ci.assert.aggregationMethod).toBe("median-run");
  });

  it("holds every category to 95 and LCP under 2.5 s", () => {
    const assertions = config.ci.assert.assertions;
    for (const category of ["performance", "accessibility", "best-practices", "seo"]) {
      expect(assertions[`categories:${category}`]).toEqual(["error", { minScore: 0.95 }]);
    }
    expect(assertions["largest-contentful-paint"]).toEqual(["error", { maxNumericValue: 2499 }]);
  });

  it("leaves the noindex 404 page out of the SEO run", () => {
    expect(config.ci.collect.autodiscoverUrlBlocklist).toContain("/404.html");
  });
});
