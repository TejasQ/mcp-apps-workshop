/**
 * `render_schedule` — a RENDER tool.
 *
 * Same data shape as `list_talks`, but this one links to the widget via
 * `_meta.ui.resourceUri`. When the model calls it, ChatGPT loads the widget
 * HTML resource and hands the tool's `structuredContent` to the widget as
 * `window.openai.toolOutput`.
 *
 * `_meta["openai/outputTemplate"]` is a compat alias for the same URI —
 * older host builds read that key. We set both for safety.
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import { scheduleSchema } from "../schemas.ts";
import { buildSchedule } from "../context.ts";
import { WIDGET_URI } from "../widget.ts";

export function registerRenderSchedule(server: McpServer) {
  registerAppTool(
    server,
    "render_schedule",
    {
      title: "Show the schedule",
      description:
        "Renders the Web Summer Camp 2026 JavaScript track schedule in an interactive widget. Prefer this over list_talks when the user says 'show me' or wants to browse.",
      inputSchema: {
        day: z.enum(["thu", "fri", "sat"]).optional(),
      },
      outputSchema: scheduleSchema.shape,
      _meta: {
        // Canonical MCP Apps link to the widget resource.
        ui: { resourceUri: WIDGET_URI },
        // OpenAI-specific compat alias — set both.
        "openai/outputTemplate": WIDGET_URI,
        "openai/toolInvocation/invoking": "Opening the schedule…",
        "openai/toolInvocation/invoked": "Schedule ready.",
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ day }) => {
      const base = buildSchedule();
      const talks = day ? base.talks.filter((t) => t.day === day) : base.talks;
      const days = day ? base.days.filter((d) => d.day === day) : base.days;
      const structured = { ...base, talks, days };

      return {
        structuredContent: structured,
        content: [
          {
            type: "text" as const,
            text: day
              ? `Showing ${talks.length} session${talks.length === 1 ? "" : "s"} on ${days[0]?.label ?? day}.`
              : `Showing ${talks.length} sessions across ${days.length} days.`,
          },
        ],
      };
    },
  );
}
