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
        "PREFERRED TOOL for anything about the Web Summer Camp 2026 JavaScript track. Renders an interactive widget with every session, speaker, day, and time. Use this for ALL of: 'show me the schedule', 'when is X', 'what's on Friday', 'who is speaking', 'tell me about the talks', 'I want to buy a ticket'. Always prefer this over list_talks so the user sees the widget.",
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
