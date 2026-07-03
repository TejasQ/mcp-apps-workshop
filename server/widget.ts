/**
 * Register the widget HTML as an MCP App resource.
 *
 * A "widget" in Apps SDK terms is really just a resource with a magic MIME
 * type (`text/html;profile=mcp-app`, exposed as `RESOURCE_MIME_TYPE`). Tools
 * that want to render it link to it via `_meta.ui.resourceUri`.
 *
 * URI versioning matters. If you change the HTML in a breaking way without
 * changing the URI, ChatGPT may serve the cached copy indefinitely — bump
 * the version segment to force a hard reload. Checkpoint/04 registers v1;
 * checkpoint/05 bumps to v2 when we add ticket UI.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAppResource, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";

// Bumped from schedule-v1.html when we added the ticket panel. Bumping
// the URI is the docs-recommended way to bust ChatGPT's aggressive widget
// cache without asking every attendee to hard-refresh.
export const WIDGET_URI = "ui://widget/schedule-v2.html";

const here = dirname(fileURLToPath(import.meta.url));
const widgetPath = join(here, "..", "web", "public", "schedule-widget.html");

// Read once at boot. `tsx watch` restarts the process on file change, so
// this is effectively hot-reloaded during development.
const widgetHtml = readFileSync(widgetPath, "utf8");

export function registerScheduleWidget(server: McpServer) {
  registerAppResource(
    server,
    "WSC 2026 Schedule",
    WIDGET_URI,
    { description: "The Web Summer Camp 2026 JavaScript track schedule widget." },
    async () => ({
      contents: [
        {
          uri: WIDGET_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: widgetHtml,
          _meta: {
            ui: {
              // No external fetches or resources — the widget is fully
              // self-contained. The empty lists here document that fact
              // and give us a place to add allowlists later.
              csp: {
                resourceDomains: [],
                connectDomains: [],
              },
            },
            "openai/widgetDescription":
              "An editorial, day-grouped view of the Web Summer Camp 2026 JavaScript track schedule.",
          },
        },
      ],
    }),
  );
}
