import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import type { AstroIntegration } from "astro";
import { serve } from "./serve";

// Prints the /cv page to cv.pdf from the same content and tokens as the site (the PDF cannot drift
// from the page), then removes the page: only the PDF is published.
export function cvPdf(): AstroIntegration {
  return {
    name: "cv-pdf",
    hooks: {
      "astro:build:done": async ({ dir }) => {
        const out = fileURLToPath(dir).replace(/\/$/, "");
        // SKIP_BROWSER_RENDER covers both build-time browser renders (the CV PDF and the preview image); tests that only read the page set it to stay fast on a shared machine.
        if (process.env.SKIP_BROWSER_RENDER === "1") {
          await rm(join(out, "cv"), { recursive: true, force: true });
          return;
        }
        const server = serve(out);
        await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
        const address = server.address();
        const port = typeof address === "object" && address ? address.port : 0;
        const browser = await chromium.launch();
        try {
          const page = await browser.newPage();
          await page.goto(`http://127.0.0.1:${port}/cv/`, { waitUntil: "networkidle" });
          await page.evaluate(() => document.fonts.ready);
          const pdf = await page.pdf({
            format: "A4",
            printBackground: true,
            preferCSSPageSize: true,
          });
          await writeFile(join(out, "cv.pdf"), pdf);
        } finally {
          await browser.close();
          server.close();
        }
        await rm(join(out, "cv"), { recursive: true, force: true });
      },
    },
  };
}
