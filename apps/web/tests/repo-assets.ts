import { badgeFiles } from "../src/content/load";
import type { Content } from "../src/content/schema";

// Databricks' brand rules allow only the credential images they issue, so no other file in the
// repo may carry their name or logo as an image. Only the exact public/ file the content
// configures is admitted: a same-named copy elsewhere is not self-hosted as that badge.
export function unadmittedBadgeImages(tracked: string[], content: Content): string[] {
  const admitted = new Set(badgeFiles(content).map(([, file]) => `apps/web/public${file}`));
  return tracked.filter(
    (file) =>
      /\.(png|jpe?g|svg|webp|gif|avif|ico)$/i.test(file) &&
      /databricks|champion|badge/i.test(file) &&
      !file.startsWith("docs/") &&
      !file.startsWith(".xpm/") &&
      !admitted.has(file),
  );
}
