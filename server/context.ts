/**
 * Every tool assembles its response from the same base — the schedule,
 * the days, the track metadata, and whichever ticket belongs to the
 * requesting subject. Putting the shape in one place keeps
 * `list_talks`, `render_schedule`, and `buy_ticket` in sync.
 */

import { store } from "./store.ts";
import type { Schedule } from "./schemas.ts";

/**
 * Subject for the current request. In `AUTH_MODE=noauth` this is always
 * "anon"; in `AUTH_MODE=oauth` it's the `sub` claim from the verified
 * JWT (wired up in checkpoint/06).
 */
export type Subject = string;

export const ANON_SUBJECT: Subject = "anon";

export function buildSchedule(subject: Subject = ANON_SUBJECT): Schedule {
  return {
    talks: store.talks(),
    days: store.days(),
    track: {
      id: "js",
      label: "JavaScript",
      conference: "Web Summer Camp 2026",
      conferenceUrl: "https://websummercamp.com/2026/program/js",
      location: "Hotel Ambasador, Rovinj",
      dates: "Jul 1 – 4, 2026",
    },
    ticket: store.ticketFor(subject) ?? null,
  };
}
