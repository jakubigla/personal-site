// Lighthouse CI over the production build. Lighthouse's default profile is mobile (emulated phone,
// throttled network), which is the one the budgets are written for. Three runs, judged on the median
// run, so a noisy shared runner neither fails a good page nor passes a slow one.
const { chromium } = require("@playwright/test");

module.exports = {
  ci: {
    collect: {
      staticDistDir: "./dist",
      // The 404 page is noindex on purpose, so the SEO budget (is-crawlable) does not apply to it.
      autodiscoverUrlBlocklist: ["/404.html"],
      numberOfRuns: 3,
      // The Chromium that the browser specs already install, so CI needs no second browser.
      chromePath: chromium.executablePath(),
      settings: {
        formFactor: "mobile",
        chromeFlags: "--no-sandbox --headless=new",
      },
    },
    assert: {
      // lhci's default aggregation is "optimistic", the best of the runs, which lets one lucky run
      // carry a page that misses the budget most of the time. The median run is the typical one.
      aggregationMethod: "median-run",
      assertions: {
        "categories:performance": ["error", { minScore: 0.95 }],
        "categories:accessibility": ["error", { minScore: 0.95 }],
        "categories:best-practices": ["error", { minScore: 0.95 }],
        "categories:seo": ["error", { minScore: 0.95 }],
        "largest-contentful-paint": ["error", { maxNumericValue: 2499 }],
      },
    },
    upload: { target: "filesystem", outputDir: ".lighthouseci" },
  },
};
