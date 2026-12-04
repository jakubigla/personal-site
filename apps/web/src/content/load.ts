import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { contentSchema, type Content } from "./schema";

export class ContentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContentError";
  }
}

// Every badge image the content configures, with the field that names it.
export function badgeFiles(content: Content): (readonly [string, string])[] {
  const badges = [
    ["champion.badge.file", content.champion.badge] as const,
    ...content.credentials.certifications.items.map(
      (item, i) => [`credentials.certifications.items.${i}.badge.file`, item.badge] as const,
    ),
  ];
  return badges.flatMap(([field, badge]) => (badge ? [[field, badge.file] as const] : []));
}

// The page does not show or link certification badges yet, and a badge without a link to its
// verification page breaks the brand rule, so configuring one fails the build unless
// CERTIFICATION_BADGES=on. The slice that renders them removes this flag.
function unshownCertificationBadges(content: Content): string[] {
  if (process.env.CERTIFICATION_BADGES === "on") return [];
  return content.credentials.certifications.items.flatMap((item, i) =>
    item.badge ? [`credentials.certifications.items.${i}.badge`] : [],
  );
}

export function parseContent(source: string): Content {
  let data: unknown;
  try {
    data = parse(source);
  } catch (error) {
    throw new ContentError(`Content file is not valid YAML: ${(error as Error).message}`);
  }
  const result = contentSchema.safeParse(data);
  if (result.success) return result.data;
  const lines = result.error.issues.map((issue) => {
    const where = issue.path.length ? issue.path.join(".") : "(file)";
    const extra = issue.code === "unrecognized_keys" ? `: ${issue.keys.join(", ")}` : "";
    return `  - ${where}: ${issue.message}${extra}`;
  });
  throw new ContentError(`Content file is invalid:\n${lines.join("\n")}`);
}

// CONTENT_FILE lets tests build against a fixture without touching the committed file. The
// default is relative to the working directory because a built page runs from a bundled copy of
// this module, where a path relative to the module no longer points at apps/web.
export function loadContent(): Content {
  const path = process.env.CONTENT_FILE ?? join(process.cwd(), "content/en.yaml");
  const content = parseContent(readFileSync(path, "utf8"));
  const unshown = unshownCertificationBadges(content);
  if (unshown.length) {
    const lines = unshown.map((field) => `  - ${field}: the page does not show this badge yet`);
    throw new ContentError(
      `Content file configures a badge the page cannot link:\n${lines.join("\n")}`,
    );
  }
  // A named image that is not in public/ would ship as a broken image, so it fails the build.
  const publicDir = process.env.PUBLIC_DIR ?? join(process.cwd(), "public");
  const files = [...badgeFiles(content), ["portrait.path", content.portrait.path]] as const;
  const missing = files.filter(([, file]) => file && !existsSync(join(publicDir, file)));
  if (missing.length) {
    const lines = missing.map(([field, file]) => `  - ${field}: no file public${file}`);
    throw new ContentError(`Content file names a missing file:\n${lines.join("\n")}`);
  }
  return content;
}
