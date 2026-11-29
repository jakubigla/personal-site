import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import type { AstroIntegration } from "astro";
import { OG_IMAGE_HEIGHT, OG_IMAGE_PATH, OG_IMAGE_WIDTH } from "../head/seo";
import { serve } from "./serve";

// Screenshots the /og page to og.png from the same content and tokens as the site, so the preview
// card cannot drift from the page, then removes the page: only the image is published.
export function ogImage(): AstroIntegration {
  return {
    name: "og-image",
    hooks: {
      "astro:build:done": async ({ dir }) => {
        const out = fileURLToPath(dir).replace(/\/$/, "");
        // SKIP_BROWSER_RENDER covers both build-time browser renders (this image and the CV PDF); tests that only read the page set it.
        if (process.env.SKIP_BROWSER_RENDER === "1") {
          await rm(join(out, "og"), { recursive: true, force: true });
          return;
        }
        const server = serve(out);
        await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
        const address = server.address();
        const port = typeof address === "object" && address ? address.port : 0;
        const browser = await chromium.launch();
        try {
          // The card is always the dark theme, whatever the build machine's system setting says.
          const page = await browser.newPage({
            viewport: { width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT },
            colorScheme: "dark",
          });
          await page.goto(`http://127.0.0.1:${port}/og/`, { waitUntil: "networkidle" });
          await page.evaluate(() => document.fonts.ready);
          const png = await page.screenshot({ type: "png" });
          await writeFile(join(out, OG_IMAGE_PATH), png);
        } finally {
          await browser.close();
          server.close();
        }
        await rm(join(out, "og"), { recursive: true, force: true });
      },
    },
  };
}
