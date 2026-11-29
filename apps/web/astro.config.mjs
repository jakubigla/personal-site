import { defineConfig } from "astro/config";
import { cvPdf } from "./src/print/cv-pdf.ts";

export default defineConfig({
  output: "static",
  site: "https://jacops.pl",
  devToolbar: { enabled: false },
  integrations: [cvPdf()],
});
