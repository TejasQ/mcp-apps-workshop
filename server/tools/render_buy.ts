/**
 * `render_buy` — the RENDER tool for the ticket buy screen.
 *
 * No mutation. Just returns the track metadata + current ticket state
 * (so the widget can flip to the confirmation view if the user already
 * bought) and attaches the buy widget. The actual purchase happens when
 * the widget calls `buy_ticket` via `window.openai.callTool`.
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { buySchema } from "../schemas.ts";
import { buildSchedule, getCurrentSubject } from "../context.ts";
import { BUY_WIDGET_URI } from "../widget.ts";

export function registerRenderBuy(server: McpServer) {
  registerAppTool(
    server,
    "render_buy",
    {
      title: "Open the ticket buy screen",
      description:
        "Opens the Web Summer Camp 2026 ticket buy widget. Use this whenever the user wants to buy a ticket, asks about pricing, or says anything like 'I want to go', 'sign me up', 'how much is a ticket', 'get me a pass'. The widget shows the two tiers and lets the user pick.",
      inputSchema: {},
      outputSchema: buySchema.shape,
      _meta: {
        ui: { resourceUri: BUY_WIDGET_URI },
        "openai/outputTemplate": BUY_WIDGET_URI,
        "openai/toolInvocation/invoking": "Opening the buy screen…",
        "openai/toolInvocation/invoked": "Buy screen ready.",
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      const base = buildSchedule(getCurrentSubject());
      return {
        structuredContent: {
          track: base.track,
          ticket: base.ticket,
        },
        content: [
          {
            type: "text" as const,
            text: base.ticket
              ? `You already have a ${base.ticket.tier} pass — ${base.ticket.id}.`
              : "Pick a tier: early bird €599 or standard €799.",
          },
        ],
      };
    },
  );
}
