// Lighthouse CI over the production build. Lighthouse's default profile is mobile (emulated phone,
// throttled network), which is the one the budgets are written for. Three runs, median taken, so a
// noisy shared runner does not fail a good page.
const { chromium } = require("@playwright/test");

module.exports = {
  ci: {
    collect: {
      staticDistDir: "./dist",
      numberOfRuns: 3,
      // The Chromium that the browser specs already install, so CI needs no second browser.
      chromePath: chromium.executablePath(),
      settings: {
        formFactor: "mobile",
        chromeFlags: "--no-sandbox --headless=new",
      },
    },
    assert: {
      assertions: {
        "categories:performance": ["error", { minScore: 0.95 }],
        "categories:accessibility": ["error", { minScore: 0.95 }],
        "categories:best-practices": ["error", { minScore: 0.95 }],
        "categories:seo": ["error", { minScore: 0.95 }],
        "largest-contentful-paint": ["error", { maxNumericValue: 2500 }],
      },
    },
    upload: { target: "filesystem", outputDir: ".lighthouseci" },
  },
};
