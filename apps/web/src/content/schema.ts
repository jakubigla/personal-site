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

const contentFileSchema = z.strictObject({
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
    headline: text,
    value_statement: text,
    primary_link: link,
    secondary_link: link,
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
    label,
    href:
      to === "email"
        ? `mailto:${file.contact.email}`
        : to === "cv"
          ? CV_PDF_PATH
          : file.contact[to],
  });
  return {
    ...file,
    hero: {
      ...file.hero,
      primary_link: resolve(file.hero.primary_link),
      secondary_link: resolve(file.hero.secondary_link),
    },
    footer: { ...file.footer, links: file.footer.links.map(resolve) },
  };
});

export type Content = z.output<typeof contentSchema>;
