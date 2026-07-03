/**
 * `buy_ticket` — the mutation.
 *
 * Buys a conference ticket for the current subject and returns the full
 * schedule shape with `ticket` now populated. The widget re-renders from
 * that shape when the call resolves.
 *
 * Two things worth noting for the workshop:
 *
 *   1. This tool also attaches the widget (`_meta.ui.resourceUri`). That
 *      way when the user says "buy me an early-bird ticket" in chat, they
 *      see the widget with the confirmation banner. When the widget itself
 *      calls this tool (via `window.openai.callTool`), the response is
 *      returned to the widget code and the widget updates its own state.
 *      Same tool, two entry points.
 *
 *   2. In `AUTH_MODE=noauth` the subject is a fixed "anon" — everyone
 *      shares a single ticket slot. Checkpoint/06 layers a real JWT
 *      subject on top and gates this tool with `securitySchemes:
 *      [{type:"oauth2", scopes:["tickets.write"]}]`.
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import { store, TIER_PRICING } from "../store.ts";
import { buySchema } from "../schemas.ts";
import { buildSchedule, getCurrentSubject } from "../context.ts";
import { BUY_WIDGET_URI } from "../widget.ts";
import { isOAuthMode } from "../auth/index.ts";

export function registerBuyTicket(server: McpServer) {
  registerAppTool(
    server,
    "buy_ticket",
    {
      title: "Buy a conference ticket",
      description:
        "Buys a Web Summer Camp 2026 ticket. Two tiers: 'earlybird' (€599) or 'standard' (€799). Returns the updated schedule with the new ticket attached.",
      inputSchema: {
        tier: z
          .enum(["earlybird", "standard"])
          .describe("Ticket tier. Early bird is €599; standard is €799."),
        attendeeName: z
          .string()
          .optional()
          .describe("Optional name to print on the ticket."),
      },
      outputSchema: buySchema.shape,
      _meta: {
        // Attach the buy widget so a chat-initiated buy opens the same UI
        // the widget-initiated buy uses. When the widget calls this via
        // callTool, the returned structuredContent flips its own view to
        // the confirmation state.
        ui: { resourceUri: BUY_WIDGET_URI },
        "openai/outputTemplate": BUY_WIDGET_URI,
        "openai/toolInvocation/invoking": "Placing your order…",
        "openai/toolInvocation/invoked": "Ticket confirmed.",
        // When oauth is on, advertise the security scheme so the descriptor
        // reflects the fact that this tool needs a token. The HTTP layer
        // does the actual enforcement — this is discoverability, not a gate.
        ...(isOAuthMode()
          ? {
              securitySchemes: [
                { type: "noauth" },
                { type: "oauth2", scopes: ["tickets.write"] },
              ],
              "openai/securitySchemes": [
                { type: "noauth" },
                { type: "oauth2", scopes: ["tickets.write"] },
              ],
            }
          : {}),
      },
      annotations: {
        // A purchase: not read-only, but also not destructive.
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
    },
    async ({ tier, attendeeName }) => {
      // In noauth mode this is a fixed "anon"; in oauth mode the HTTP layer
      // stamps the JWT `sub` claim via context.setCurrentSubject() before
      // dispatching the tool call.
      const subject = getCurrentSubject();
      const ticket = store.buyTicket(subject, { tier, attendeeName });
      const base = buildSchedule(subject);
      const priceLabel = `€${TIER_PRICING[tier].price}`;

      return {
        structuredContent: { track: base.track, ticket },
        content: [
          {
            type: "text" as const,
            text: `Confirmed. ${TIER_PRICING[tier].label} pass · ${priceLabel} · ${ticket.id}.`,
          },
        ],
        _meta: {
          // widget-only signal; the model never sees this
          justPurchased: true,
          ticketId: ticket.id,
        },
      };
    },
  );
}
