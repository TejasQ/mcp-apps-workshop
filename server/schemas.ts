/**
 * Zod schemas shared across tools.
 *
 * The same schema shape is used for `list_talks` and `render_schedule` so
 * the widget can always trust that `structuredContent` conforms.
 */

import { z } from "zod";

export const speakerSchema = z.object({
  name: z.string(),
  role: z.string(),
  org: z.string(),
});

export const talkSchema = z.object({
  id: z.string(),
  title: z.string(),
  speakers: z.array(speakerSchema),
  day: z.enum(["thu", "fri", "sat"]),
  date: z.string(),
  dayLabel: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  slots: z.array(z.object({ start: z.string(), end: z.string() })),
  track: z.literal("js"),
  format: z.enum(["workshop", "talk"]),
  abstract: z.string(),
  featured: z.boolean().optional(),
  featuredLabel: z.string().optional(),
});

export const ticketSchema = z.object({
  id: z.string(),
  tier: z.enum(["earlybird", "standard"]),
  price: z.number(),
  currency: z.literal("EUR"),
  purchasedAt: z.string(),
  attendeeName: z.string().optional(),
});

export const daySchema = z.object({
  day: z.enum(["thu", "fri", "sat"]),
  label: z.string(),
  date: z.string(),
});

/**
 * The canonical shape delivered to the widget as `window.openai.toolOutput`.
 * `ticket` is present only after a successful `buy_ticket`.
 */
export const scheduleSchema = z.object({
  talks: z.array(talkSchema),
  days: z.array(daySchema),
  track: z.object({
    id: z.literal("js"),
    label: z.string(),
    conference: z.string(),
    conferenceUrl: z.string().url(),
    location: z.string(),
    dates: z.string(),
  }),
  ticket: ticketSchema.nullable(),
});

export type Schedule = z.infer<typeof scheduleSchema>;

/** Shape delivered to the talk detail widget — one focused session. */
export const talkDetailSchema = z.object({
  talk: talkSchema,
  track: scheduleSchema.shape.track,
  ticket: ticketSchema.nullable(),
});

export type TalkDetail = z.infer<typeof talkDetailSchema>;

/** Shape delivered to the buy widget — no talks, just the buy surface. */
export const buySchema = z.object({
  track: scheduleSchema.shape.track,
  ticket: ticketSchema.nullable(),
});

export type BuySurface = z.infer<typeof buySchema>;
