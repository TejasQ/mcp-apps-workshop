/**
 * `list_talks` — a DATA tool.
 *
 * The data-vs-render split is a load-bearing pattern in Apps SDK apps:
 *
 *   - Data tools ARE readable by the model but DO NOT attach a widget.
 *     They return only `structuredContent`.
 *   - Render tools attach a widget via `_meta.ui.resourceUri` and are
 *     usually invoked from natural language ("show me the schedule").
 *
 * Keeping them separate means the model can answer "when is Tejas's talk?"
 * without triggering a UI render, and the widget can call the data tool
 * silently to refresh itself after a mutation.
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import { scheduleSchema } from "../schemas.ts";
import { buildSchedule } from "../context.ts";

export function registerListTalks(server: McpServer) {
  registerAppTool(
    server,
    "list_talks",
    {
      title: "List conference talks (raw data)",
      description:
        "Rarely needed. Returns the schedule as raw JSON with NO widget. Only use when the user explicitly asks for raw data, CSV, or a plain-text summary. In every other case — including 'show me the schedule', 'when is X', 'who is speaking' — call render_schedule instead so the user sees the interactive widget.",
      inputSchema: {
        day: z
          .enum(["thu", "fri", "sat"])
          .optional()
          .describe("Restrict to a single day of the conference."),
        speaker: z
          .string()
          .optional()
          .describe("Case-insensitive substring match against a speaker name."),
      },
      outputSchema: scheduleSchema.shape,
      // Data tool: no _meta.ui — this deliberately does NOT render the widget.
      // The `openai/toolInvocation/*` strings appear inline in ChatGPT while
      // the tool runs; keep them short and human.
      _meta: {
        "openai/toolInvocation/invoking": "Reading the schedule…",
        "openai/toolInvocation/invoked": "Schedule loaded.",
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ day, speaker }) => {
      const base = buildSchedule();
      let talks = base.talks;
      if (day) talks = talks.filter((t) => t.day === day);
      if (speaker) {
        const q = speaker.toLowerCase();
        talks = talks.filter((t) => t.speakers.some((s) => s.name.toLowerCase().includes(q)));
      }

      const summary =
        talks.length === 0
          ? "No sessions match that filter."
          : `${talks.length} session${talks.length === 1 ? "" : "s"} on the JavaScript track.`;

      return {
        structuredContent: { ...base, talks },
        content: [{ type: "text" as const, text: summary }],
      };
    },
  );
}
