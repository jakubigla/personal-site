import { createServer } from "node:http";
import { readFile, rm, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import type { AstroIntegration } from "astro";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".svg": "image/svg+xml",
};

// Serves the built files on loopback so the print page loads its CSS and fonts the way a visitor
// would; a file:// page cannot resolve the root-relative asset paths.
function serve(dir: string) {
  return createServer((req, res) => {
    const path = normalize(decodeURIComponent((req.url ?? "/").split("?")[0]));
    const file = join(dir, path.endsWith("/") ? `${path}index.html` : path);
    if (!file.startsWith(dir)) {
      res.writeHead(403).end();
      return;
    }
    readFile(file).then(
      (body) =>
        res
          .writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" })
          .end(body),
      () => res.writeHead(404).end(),
    );
  });
}

// Prints the /cv page to cv.pdf from the same content and tokens as the site (the PDF cannot drift
// from the page), then removes the page: only the PDF is published.
export function cvPdf(): AstroIntegration {
  return {
    name: "cv-pdf",
    hooks: {
      "astro:build:done": async ({ dir }) => {
        const out = fileURLToPath(dir).replace(/\/$/, "");
        // Unit tests that only inspect the page skip the browser to stay fast on a shared machine.
        if (process.env.SKIP_CV_PDF === "1") {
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
