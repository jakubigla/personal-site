import { z } from "zod";
import { AREA_IDS } from "../graph/data";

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
export const MAIN_SECTIONS = [
  "hero",
  "proof_strip",
  "selected_work",
  "how_i_can_help",
  "how_i_deliver",
  "timeline",
  "credentials",
  "motion_demo",
] as const;

// A file the content names lives under public/: a site path, never a protocol-relative URL
// (that would ship a third-party image) and never a `..` climb out of public/.
const sitePath = (example: string) =>
  z
    .string()
    .regex(/^(?!\/\/)(?!.*(^|\/)\.\.(\/|$))\/[\w./-]+$/, `must be a site path such as ${example}`);

// A badge is an issued credential image, so its link must go to an issuer's own verification host
// rather than any URL the content happens to hold.
const badgeVerifiedOn = (hosts: readonly string[]) =>
  z.strictObject({
    file: sitePath("/champion.png"),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    verify_url: url.refine((value) => hosts.includes(new URL(value).hostname), {
      message: `must be a URL on ${hosts.join(" or ")}`,
    }),
    alt: text,
  });
// The Champion credential is issued by Databricks alone; certifications come from several issuers.
const CHAMPION_HOSTS = ["credentials.databricks.com"];
const CERTIFICATION_HOSTS = [...CHAMPION_HOSTS, "www.credly.com", "learn.microsoft.com"];

const workCard = z.strictObject({
  label: text,
  years: text,
  problem: text,
  built: text,
  outcome: text,
  // The part of the background graph the card relates to; hovering or focusing the card lights it.
  graph_area: z.enum(AREA_IDS),
  // Every card shows a row of tech pills (AC8): at least one, each named by its source.
  tech: z.array(text).min(1),
});

const offerItem = z.strictObject({
  title: text,
  for: text,
  get: text,
});

// `url` is a public verification or event page, shown as a link on the name. A badge brings its own
// link, and an entry carries only one.
const certification = z
  .strictObject({
    name: text,
    url: url.optional(),
    badge: badgeVerifiedOn(CERTIFICATION_HOSTS).optional(),
    expiry: z
      .union([z.iso.date(), z.literal("never")], { error: "must be a date (YYYY-MM-DD) or never" })
      .optional(),
  })
  .superRefine(({ name, url, badge, expiry }, context) => {
    if (url && badge) {
      context.addIssue({
        code: "custom",
        path: ["url"],
        message: "leave out url when there is a badge: the badge's verify_url is the one link",
      });
    }
    // A lapsed credential must never be published as current, so the build stops here. It is still
    // valid on its expiry date; days are compared in UTC.
    if (expiry && expiry !== "never" && expiry < new Date().toISOString().slice(0, 10)) {
      context.addIssue({
        code: "custom",
        path: ["expiry"],
        message: `${name} expired on ${expiry}: remove the entry`,
      });
    }
  });
const session = z.strictObject({
  event: text,
  place: text,
  date: text,
  talk: text,
  url: url.optional(),
});

// The Polish NIP checksum: the first nine digits weighted 6,5,7,2,3,4,5,6,7, sum mod 11 is the tenth.
const NIP_WEIGHTS = [6, 5, 7, 2, 3, 4, 5, 6, 7];
function isValidNip(nip: string): boolean {
  const sum = NIP_WEIGHTS.reduce((total, weight, i) => total + weight * Number(nip[i]), 0);
  return sum % 11 === Number(nip[9]);
}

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
    badge: badgeVerifiedOn(CHAMPION_HOSTS).optional(),
  }),
  // No path: the page shows an initials placeholder. A path swaps in the image, nothing else.
  portrait: z.strictObject({
    path: sitePath("/portrait.jpg").optional(),
  }),
  sections: z.strictObject({
    hero: z.boolean(),
    proof_strip: z.boolean(),
    selected_work: z.boolean(),
    how_i_can_help: z.boolean(),
    credentials: z.boolean(),
    how_i_deliver: z.boolean(),
    timeline: z.boolean(),
    motion_demo: z.boolean(),
    footer: z.boolean(),
  }),
  contact: z.strictObject({
    email: z.email(),
    linkedin: url,
    github: url,
    // The public repository of this site, linked from the footer's built note.
    repo: url,
  }),
  // Act 1's starting point: the plain page this site replaces.
  opening: z.strictObject({ old_title: text }),
  graph: z.strictObject({
    // One label per area of the graph, in the order they appear.
    practice_areas: z
      .array(z.strictObject({ id: z.enum(AREA_IDS), label: text }))
      .refine(
        (areas) =>
          areas.length === AREA_IDS.length &&
          AREA_IDS.every((id) => areas.some((area) => area.id === id)),
        { message: `must name each of ${AREA_IDS.join(", ")} exactly once` },
      ),
  }),
  hero: z.strictObject({
    name: text,
    role: text,
    value_statement: text,
    primary_link: link,
    secondary_link: link,
    tertiary_link: link,
  }),
  proof: z.strictObject({
    // The strip's accessible name: it has no visible heading.
    label: text,
    // A strip reads as proof only at a glance: fewer than 4 looks thin, more than 6 stops being scannable.
    items: z
      .array(
        z.strictObject({
          value: text,
          label: text,
          // The one scale figure drawn as a bar that outgrows its card; the other numbers count up.
          breakout: z.boolean().optional(),
        }),
      )
      .min(4)
      .max(6)
      .refine((items) => items.filter((item) => item.breakout).length <= 1, {
        message: "at most one item can break out of its card",
      }),
  }),
  // A card may carry only a label the content file allows: the repository is public, so a real
  // client name must be added there on purpose, never typed straight onto a card. The label text
  // lives in the content file alone, so no script file repeats it.
  selected_work: z
    .strictObject({
      title: text,
      allowed_labels: z.array(text).min(1),
      labels: z.strictObject({ problem: text, built: text, outcome: text }),
      cards: z.array(workCard).min(4).max(6),
    })
    .superRefine((work, ctx) => {
      work.cards.forEach((card, i) => {
        if (!work.allowed_labels.includes(card.label)) {
          ctx.addIssue({
            code: "custom",
            message: "is not one of selected_work.allowed_labels",
            path: ["cards", i, "label"],
          });
        }
      });
    }),
  how_i_can_help: z.strictObject({
    title: text,
    labels: z.strictObject({ for: text, get: text }),
    items: z.array(offerItem).length(4),
    result_line: text,
  }),
  credentials: z.strictObject({
    certifications: z.strictObject({ title: text, items: z.array(certification).min(1) }),
    speaking: z.strictObject({ title: text, sessions: z.array(session).min(1) }),
  }),
  how_i_deliver: z.strictObject({
    title: text,
    body: text,
  }),
  timeline: z.strictObject({
    title: text,
    // Ends the year range of the current role, e.g. "2025-now".
    current_label: text,
    entries: z
      .array(
        z
          .strictObject({
            employer: text,
            start: z.number().int().min(1900).max(2100),
            // Absent means the role is current.
            end: z.number().int().min(1900).max(2100).optional(),
            // Optional: shown only when the PO supplies a sourced line for the role.
            description: text.optional(),
          })
          .refine((entry) => entry.end === undefined || entry.end >= entry.start, {
            message: "end is before start",
          }),
      )
      .min(1),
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
    // The company tax number, shown beside the entity; ten digits.
    nip: z
      .string()
      .regex(/^\d{10}$/)
      .refine(isValidNip, { message: "not a valid NIP (checksum fails)" }),
    // The name the tax number is shown under, e.g. "NIP".
    nip_label: text,
    privacy_note: text,
    built_note: z.strictObject({ title: text, text, link_label: text }),
    links: z.array(link).min(1),
  }),
});

// Layout code gets ready-to-render hrefs; resolving them here keeps the contact lookup in one spot.
export const contentSchema = contentFileSchema.transform((file) => {
  const resolve = ({ label, to }: z.infer<typeof link>) => ({
    to,
    label: label ?? file.contact.email,
    href:
      to === "email"
        ? `mailto:${file.contact.email}`
        : to === "cv"
          ? CV_PDF_PATH
          : file.contact[to],
  });
  const timeline = {
    ...file.timeline,
    // Sorted here so the order never depends on how the file happens to list the roles.
    entries: file.timeline.entries
      .map((entry) => ({
        ...entry,
        years: `${entry.start}-${entry.end ?? file.timeline.current_label}`,
      }))
      .sort((a, b) => b.start - a.start || (b.end ?? Infinity) - (a.end ?? Infinity)),
  };
  return {
    ...file,
    timeline,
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
    footer: {
      ...file.footer,
      built_note: { ...file.footer.built_note, href: file.contact.repo },
      links: file.footer.links.map(resolve),
    },
  };
});

export type Content = z.output<typeof contentSchema>;
