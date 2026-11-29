import { z } from "zod";

// Strict objects: an unknown key (a mistyped section flag, say) must fail the build, not vanish.
const text = z.string().trim().min(1);
const url = z.url({ protocol: /^https$/ });
// A link names a contact fact rather than repeating it, so each fact is edited in one place.
// "cv" is the build's own PDF, not a contact fact.
export const CV_PDF_PATH = "/cv.pdf";
const link = z.strictObject({
  label: text,
  to: z.enum(["email", "linkedin", "github", "cv"]),
});

// The Polish NIP checksum: the first nine digits weighted 6,5,7,2,3,4,5,6,7, sum mod 11 is the tenth.
const NIP_WEIGHTS = [6, 5, 7, 2, 3, 4, 5, 6, 7];
function isValidNip(nip: string): boolean {
  const sum = NIP_WEIGHTS.reduce((total, weight, i) => total + weight * Number(nip[i]), 0);
  return sum % 11 === Number(nip[9]);
}

const contentFileSchema = z.strictObject({
  sections: z.strictObject({
    hero: z.boolean(),
    proof_strip: z.boolean(),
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
  hero: z.strictObject({
    name: text,
    role: text,
    headline: text,
    value_statement: text,
    primary_link: link,
    secondary_link: link,
  }),
  proof: z.strictObject({
    // The strip's accessible name: it has no visible heading.
    label: text,
    // A strip reads as proof only at a glance: fewer than 4 looks thin, more than 6 stops being scannable.
    items: z
      .array(z.strictObject({ value: text, label: text }))
      .min(4)
      .max(6),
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
    label,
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
    hero: {
      ...file.hero,
      primary_link: resolve(file.hero.primary_link),
      secondary_link: resolve(file.hero.secondary_link),
    },
    footer: {
      ...file.footer,
      built_note: { ...file.footer.built_note, href: file.contact.repo },
      links: file.footer.links.map(resolve),
    },
  };
});

export type Content = z.output<typeof contentSchema>;
