import { defineConfig } from "astro/config";
import { cvPdf } from "./src/print/cv-pdf.ts";
import { ogImage } from "./src/print/og-image.ts";

export default defineConfig({
  output: "static",
  site: "https://jacops.pl",
  devToolbar: { enabled: false },
  integrations: [cvPdf(), ogImage()],
  // The CSP allows same-origin scripts only (ADR-0004), so the motion script must stay a file.
  vite: { build: { assetsInlineLimit: 0 } },
});
