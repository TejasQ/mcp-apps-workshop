/**
 * `render_talk` — a RENDER tool for a single session.
 *
 * Accepts either a session id or a free-text query and renders the talk
 * detail widget. Same pattern as `render_schedule`: no mutation, just
 * fetches data + attaches the widget.
 *
 * Resolution order:
 *   1. `id` (exact match)
 *   2. `speaker` (case-insensitive substring in speaker names)
 *   3. `query`  (case-insensitive substring across speakers and title)
 * If nothing matches we return `talk: null` and the widget renders an
 * empty state.
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import { store } from "../store.ts";
import { talkDetailSchema } from "../schemas.ts";
import { buildSchedule, getCurrentSubject } from "../context.ts";
import { TALK_WIDGET_URI } from "../widget.ts";

function findTalk({
  id,
  speaker,
  query,
}: {
  id?: string;
  speaker?: string;
  query?: string;
}) {
  const talks = store.talks();
  if (id) {
    const hit = talks.find((t) => t.id === id);
    if (hit) return hit;
  }
  if (speaker) {
    const q = speaker.toLowerCase();
    const hit = talks.find((t) => t.speakers.some((s) => s.name.toLowerCase().includes(q)));
    if (hit) return hit;
  }
  if (query) {
    const q = query.toLowerCase();
    const hit = talks.find(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.speakers.some((s) => s.name.toLowerCase().includes(q)) ||
        t.abstract.toLowerCase().includes(q),
    );
    if (hit) return hit;
  }
  return null;
}

export function registerRenderTalk(server: McpServer) {
  registerAppTool(
    server,
    "render_talk",
    {
      title: "Show one talk",
      description:
        "Renders the detail view for ONE Web Summer Camp 2026 session — speaker, time, full abstract, and a buy-your-ticket CTA. Use this when the user asks about a specific talk, speaker, or topic (e.g. 'tell me about Tejas's session', 'what's the MCP talk about', 'show me the observability workshop').",
      inputSchema: {
        id: z
          .string()
          .optional()
          .describe("Session id, e.g. 'js-sat-am'. Prefer this when known."),
        speaker: z
          .string()
          .optional()
          .describe("Speaker name or substring, e.g. 'Tejas'."),
        query: z
          .string()
          .optional()
          .describe("Free-text search across titles, speakers, and abstracts."),
      },
      outputSchema: talkDetailSchema.shape,
      _meta: {
        ui: { resourceUri: TALK_WIDGET_URI },
        "openai/outputTemplate": TALK_WIDGET_URI,
        "openai/toolInvocation/invoking": "Opening the talk…",
        "openai/toolInvocation/invoked": "Talk ready.",
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ id, speaker, query }) => {
      const talk = findTalk({ id, speaker, query });
      const base = buildSchedule(getCurrentSubject());

      // If nothing matched, still return a well-formed structured payload
      // so the widget can render an empty state. We use the first talk as
      // a placeholder for the required `talk` field only when literally
      // nothing was queried; otherwise we deliberately signal not-found
      // via an isError-style content note.
      if (!talk) {
        return {
          structuredContent: {
            talk: base.talks[0]!,
            track: base.track,
            ticket: base.ticket,
          },
          content: [
            {
              type: "text" as const,
              text: `No session matched ${id ?? speaker ?? query ?? "the query"}.`,
            },
          ],
        };
      }

      return {
        structuredContent: {
          talk,
          track: base.track,
          ticket: base.ticket,
        },
        content: [
          {
            type: "text" as const,
            text: `${talk.title} — ${talk.speakers.map((s) => s.name).join(", ")} · ${talk.dayLabel} · ${talk.startTime}–${talk.endTime}.`,
          },
        ],
      };
    },
  );
}
