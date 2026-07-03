/**
 * In-memory data for the app.
 *
 * Two things live here:
 *   - `talks`: the seed schedule (Web Summer Camp 2026, JS track). Read-only.
 *   - `tickets`: the tickets a user has bought. Mutated by `buy_ticket`.
 *
 * We keep tickets keyed by *subject* so the same code path works whether
 * we're in `AUTH_MODE=noauth` (subject = "anon") or `AUTH_MODE=oauth`
 * (subject = the `sub` claim from the verified JWT).
 *
 * Kept deliberately tiny so the workshop stays focused on the Apps SDK,
 * not on a database. Ticket state persists for the lifetime of the
 * process — restart the server to reset.
 */

import { randomUUID } from "node:crypto";

export type Speaker = {
  name: string;
  role: string;
  org: string;
};

export type Talk = {
  id: string;
  title: string;
  speakers: Speaker[];
  day: "thu" | "fri" | "sat";
  date: string; // ISO date (day-only): '2026-07-02'
  dayLabel: string; // 'Thursday · Jul 2'
  startTime: string; // '10:00'
  endTime: string; // '13:00'
  slots: { start: string; end: string }[]; // internal breakdown of the sessions
  track: "js";
  format: "workshop" | "talk";
  abstract: string;
  /** Marks a session as visually highlighted in the widget. */
  featured?: boolean;
  /** Short label rendered next to a featured session. */
  featuredLabel?: string;
};

export type TicketTier = "earlybird" | "standard";

export type Ticket = {
  id: string;
  tier: TicketTier;
  price: number;
  currency: "EUR";
  purchasedAt: string; // ISO datetime
  attendeeName?: string;
};

export const TIER_PRICING: Record<TicketTier, { price: number; label: string }> = {
  earlybird: { price: 599, label: "Early bird" },
  standard: { price: 799, label: "Standard" },
};

const talks: Talk[] = [
  {
    id: "js-thu-am",
    title: "From Lizard to Wizard: Engineering Excellence Workshop",
    speakers: [{ name: "Dan Neciu", role: "Lead Engineer", org: "Rover.com" }],
    day: "thu",
    date: "2026-07-02",
    dayLabel: "Thursday · Jul 2",
    startTime: "10:00",
    endTime: "13:00",
    slots: [
      { start: "10:00", end: "11:15" },
      { start: "11:45", end: "13:00" },
    ],
    track: "js",
    format: "workshop",
    abstract:
      "A hands-on tour of the habits, tools, and mental models that turn scrappy engineers into ones who ship reliably.",
  },
  {
    id: "js-thu-pm",
    title: "Defy Architectural Uncertainty by Building Schrödinger's App",
    speakers: [
      { name: "Bas Meeuwissen", role: "Co-Founder", org: "Masking Technology" },
      { name: "Peter van Vliet", role: "Co-Founder", org: "Masking Technology" },
    ],
    day: "thu",
    date: "2026-07-02",
    dayLabel: "Thursday · Jul 2",
    startTime: "14:15",
    endTime: "17:15",
    slots: [
      { start: "14:15", end: "15:30" },
      { start: "16:00", end: "17:15" },
    ],
    track: "js",
    format: "workshop",
    abstract:
      "Techniques for making architectural decisions when the requirements have not decided yet — build the app in superposition, then collapse the state.",
  },
  {
    id: "js-fri-am",
    title: "Building Interfaces for AI Agents with MCP Apps, A2UI, and AG-UI",
    speakers: [{ name: "Mark Edmondson", role: "AI Platform Engineer & GDE", org: "" }],
    day: "fri",
    date: "2026-07-03",
    dayLabel: "Friday · Jul 3",
    startTime: "10:00",
    endTime: "13:00",
    slots: [
      { start: "10:00", end: "11:15" },
      { start: "11:45", end: "13:00" },
    ],
    track: "js",
    format: "workshop",
    abstract:
      "Compare the three emerging protocols for giving AI agents a real interface, and build one of each end-to-end.",
  },
  {
    id: "js-fri-pm",
    title: "Seeing the Unseen: Observability for your JavaScript apps",
    speakers: [
      { name: "Dani Coll", role: "Lead Developer Advocate", org: "Dynatrace" },
      { name: "Indermohan Singh", role: "Lead Developer Advocate", org: "Dynatrace" },
    ],
    day: "fri",
    date: "2026-07-03",
    dayLabel: "Friday · Jul 3",
    startTime: "14:15",
    endTime: "17:15",
    slots: [
      { start: "14:15", end: "15:30" },
      { start: "16:00", end: "17:15" },
    ],
    track: "js",
    format: "workshop",
    abstract:
      "Instrument a JavaScript app end-to-end — from browser to backend — with OpenTelemetry and modern tracing tools.",
  },
  {
    id: "js-sat-am",
    title: "Building MCP Apps: Branded Experiences Inside ChatGPT",
    speakers: [{ name: "Tejas Kumar", role: "Developer Advocate", org: "IBM" }],
    day: "sat",
    date: "2026-07-04",
    dayLabel: "Saturday · Jul 4",
    startTime: "10:00",
    endTime: "13:00",
    slots: [
      { start: "10:00", end: "11:15" },
      { start: "11:45", end: "13:00" },
    ],
    track: "js",
    format: "workshop",
    abstract:
      "This workshop. Build a full ChatGPT app on the OpenAI Apps SDK — with your own UI, your own domain, and your own auth.",
    featured: true,
    featuredLabel: "you are here",
  },
  {
    id: "js-sat-pm",
    title: "0/140k LOC — Using agents to build complex apps that actually work",
    speakers: [{ name: "Hrvoje Čop", role: "CTO", org: "Polymachine" }],
    day: "sat",
    date: "2026-07-04",
    dayLabel: "Saturday · Jul 4",
    startTime: "14:15",
    endTime: "15:30",
    slots: [{ start: "14:15", end: "15:30" }],
    track: "js",
    format: "talk",
    abstract:
      "The story of shipping a 140,000-line codebase where agents wrote almost all of it — and the process that made it possible.",
  },
];

// Tickets keyed by subject. In noauth mode we use "anon"; in oauth mode
// the token's `sub` claim.
const tickets = new Map<string, Ticket>();

export const store = {
  talks(): Talk[] {
    return talks;
  },

  getTalk(id: string): Talk | undefined {
    return talks.find((t) => t.id === id);
  },

  ticketFor(subject: string): Ticket | undefined {
    return tickets.get(subject);
  },

  buyTicket(subject: string, input: { tier: TicketTier; attendeeName?: string }): Ticket {
    const price = TIER_PRICING[input.tier].price;
    const ticket: Ticket = {
      id: `WSC-2026-${randomUUID().slice(0, 4).toUpperCase()}`,
      tier: input.tier,
      price,
      currency: "EUR",
      purchasedAt: new Date().toISOString(),
      attendeeName: input.attendeeName,
    };
    tickets.set(subject, ticket);
    return ticket;
  },

  days(): { day: Talk["day"]; label: string; date: string }[] {
    const seen = new Map<string, { day: Talk["day"]; label: string; date: string }>();
    for (const t of talks) {
      if (!seen.has(t.day)) seen.set(t.day, { day: t.day, label: t.dayLabel, date: t.date });
    }
    return [...seen.values()];
  },

  /** Wipes all bought tickets — used by POST /debug/reset. */
  reset() {
    tickets.clear();
  },
};
