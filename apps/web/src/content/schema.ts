import { z } from "zod";

// Strict objects: an unknown key (a mistyped section flag, say) must fail the build, not vanish.
const text = z.string().trim().min(1);
const url = z.url({ protocol: /^https$/ });
// A link names a contact fact rather than repeating it, so each fact is edited in one place.
// "cv" is the build's own PDF, not a contact fact.
export const CV_PDF_PATH = "/cv.pdf";
// An email link may leave out its label to show the address itself, so the address is written
// once; every other link names its own visible text.
const link = z
  .strictObject({
    label: text.optional(),
    to: z.enum(["email", "linkedin", "github", "cv"]),
  })
  .refine((value) => value.label !== undefined || value.to === "email", {
    message: "needs a label unless it links to email",
    path: ["label"],
  });

// Main-column sections the page can order; the footer always closes the page.
export const MAIN_SECTIONS = ["hero", "how_i_deliver", "motion_demo"] as const;

// A file the content names lives under public/: a site path, never a protocol-relative URL
// (that would ship a third-party image) and never a `..` climb out of public/.
const sitePath = (example: string) =>
  z
    .string()
    .regex(/^(?!\/\/)(?!.*(^|\/)\.\.(\/|$))\/[\w./-]+$/, `must be a site path such as ${example}`);

// The badge is the official credential file only, so its link must go to Databricks' own
// verification host rather than any URL the content happens to hold.
const badge = z.strictObject({
  file: sitePath("/champion.png"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  verify_url: url.refine((value) => new URL(value).hostname === "credentials.databricks.com", {
    message: "must be a credentials.databricks.com URL",
  }),
  alt: text,
});

const contentFileSchema = z.strictObject({
  section_order: z
    .array(z.enum(MAIN_SECTIONS))
    .refine(
      (order) => order.length === MAIN_SECTIONS.length && new Set(order).size === order.length,
      {
        message: `must list each of ${MAIN_SECTIONS.join(", ")} exactly once`,
      },
    ),
  champion: z.strictObject({
    status: text,
    badge: badge.optional(),
  }),
  // No path: the page shows an initials placeholder. A path swaps in the image, nothing else.
  portrait: z.strictObject({
    path: sitePath("/portrait.jpg").optional(),
  }),
  sections: z.strictObject({
    hero: z.boolean(),
    how_i_deliver: z.boolean(),
    motion_demo: z.boolean(),
    footer: z.boolean(),
  }),
  contact: z.strictObject({
    email: z.email(),
    linkedin: url,
    github: url,
  }),
  hero: z.strictObject({
    name: text,
    role: text,
    value_statement: text,
    primary_link: link,
    secondary_link: link,
    tertiary_link: link,
  }),
  how_i_deliver: z.strictObject({
    title: text,
    body: text,
  }),
  motion_demo: z.strictObject({
    eyebrow: text,
    title: text,
    body: text,
    track: z.strictObject({ start: text, end: text }),
    steps: z.array(z.strictObject({ title: text, body: text })).min(1),
  }),
  footer: z.strictObject({
    entity: text,
    privacy_note: text,
    links: z.array(link).min(1),
  }),
});

// Layout code gets ready-to-render hrefs; resolving them here keeps the contact lookup in one spot.
export const contentSchema = contentFileSchema.transform((file) => {
  const resolve = ({ label, to }: z.infer<typeof link>) => ({
    label: label ?? file.contact.email,
    href:
      to === "email"
        ? `mailto:${file.contact.email}`
        : to === "cv"
          ? CV_PDF_PATH
          : file.contact[to],
  });
  return {
    ...file,
    // Alt text is built from the name, so no fact (name, role) is written twice in the file.
    portrait: { ...file.portrait, alt: `Portrait of ${file.hero.name}` },
    hero: {
      ...file.hero,
      // The decided headline is composed, so the status is still written once (champion.status).
      headline: `${file.hero.role}. ${file.champion.status}.`,
      primary_link: resolve(file.hero.primary_link),
      secondary_link: resolve(file.hero.secondary_link),
      tertiary_link: resolve(file.hero.tertiary_link),
    },
    footer: { ...file.footer, links: file.footer.links.map(resolve) },
  };
});

export type Content = z.output<typeof contentSchema>;
