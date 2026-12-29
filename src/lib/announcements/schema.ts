import { z } from "zod";

/**
 * Announcements (content/announcements/*.mdx): a short notice from George on the members home
 * screen, between two dates (Ed, 2026-12-28). Added in Studio → Announcements; members can close
 * one, and it stays closed for them on that device.
 */
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const announcementFrontmatterSchema = z
  .object({
    title: z.string().min(1).max(80).meta({ label: "Headline", placeholder: "Studio A is closed Friday" }),
    slug: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "lowercase, hyphens only")
      .meta({ label: "Short name", help: "Lowercase words joined by hyphens, like studio-a-closed. Members never see it." }),
    message: z.string().min(1).max(300).meta({ label: "Message", input: "textarea", placeholder: "We're fixing the sound booth. Studio A reopens Saturday at 9am.", help: "One to three sentences. Shows under the headline." }),
    showFrom: z.string().regex(DAY, "Write the date as YYYY-MM-DD.").meta({ label: "Show from", input: "date", help: "The first day members see it." }),
    showUntil: z.string().regex(DAY, "Write the date as YYYY-MM-DD.").meta({ label: "Show until", input: "date", help: "The last day members see it. After that it disappears by itself." }),
    link: z.string().optional().meta({ label: "Link (optional)", placeholder: "/studio-productions/open-mic", help: "A page on this site (starting with /) or a full web address." }),
    linkLabel: z.string().max(30).optional().meta({ label: "Link button text (optional)", placeholder: "See the details" }),
  })
  .strict()
  .refine((a) => a.showUntil >= a.showFrom, { message: "Show until can't be before Show from.", path: ["showUntil"] });

export type Announcement = z.infer<typeof announcementFrontmatterSchema>;
