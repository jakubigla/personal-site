import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

const root = new URL("..", import.meta.url).pathname;

// Databricks' brand rules allow only the credential file they issue, so nothing else in the
// repo may carry their name or logo as an image.
describe("repository assets", () => {
  it("holds no Databricks logo or badge besides the configured official credential file", () => {
    const tracked = spawnSync("git", ["ls-files", "--full-name", "-z"], {
      cwd: root,
      encoding: "utf8",
    })
      .stdout.split("\0")
      .filter(Boolean);
    const content = parse(readFileSync(join(root, "content/en.yaml"), "utf8")) as {
      champion: { badge?: { file: string } };
    };
    const official = content.champion.badge?.file.replace(/^\//, "");
    const images = tracked.filter(
      (file) =>
        /\.(png|jpe?g|svg|webp|gif|avif|ico)$/i.test(file) &&
        /databricks|champion|badge/i.test(file) &&
        !file.startsWith("docs/") &&
        !file.startsWith(".xpm/") &&
        !(official && file.endsWith(`public/${official}`)),
    );
    expect(images).toEqual([]);
  });
});
