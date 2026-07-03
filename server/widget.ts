/**
 * Register widget HTML files as MCP App resources.
 *
 * A "widget" in Apps SDK terms is a resource with a magic MIME type
 * (`text/html;profile=mcp-app`, exposed as `RESOURCE_MIME_TYPE`). Tools
 * that render a widget link to it via `_meta.ui.resourceUri`.
 *
 * The app has THREE widgets, one per user surface:
 *
 *   SCHEDULE_WIDGET_URI  ← `render_schedule`
 *   TALK_WIDGET_URI      ← `render_talk`
 *   BUY_WIDGET_URI       ← `render_buy` + `buy_ticket`
 *
 * URI versioning matters. If you change a widget in a breaking way, bump
 * its version segment so ChatGPT re-fetches instead of serving its cached
 * copy. We also register the *current* HTML under every previous URI as a
 * safety net so cached tool descriptors still resolve.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAppResource, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";

export const SCHEDULE_WIDGET_URI = "ui://widget/schedule-v4.html";
export const TALK_WIDGET_URI = "ui://widget/talk-v3.html";
export const BUY_WIDGET_URI = "ui://widget/buy-v3.html";

// Deprecated URIs that older tool descriptors may still point at. All of
// them resolve to the current HTML so a stale cache doesn't force the
// attendee to delete and re-add the connector.
const SCHEDULE_LEGACY = [
  "ui://widget/schedule-v1.html",
  "ui://widget/schedule-v2.html",
  "ui://widget/schedule-v3.html",
];
const TALK_LEGACY = ["ui://widget/talk-v1.html", "ui://widget/talk-v2.html"];
const BUY_LEGACY = ["ui://widget/buy-v1.html", "ui://widget/buy-v2.html"];

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, "..", "web", "public");

const scheduleHtml = readFileSync(join(publicDir, "schedule-widget.html"), "utf8");
const talkHtml = readFileSync(join(publicDir, "talk-widget.html"), "utf8");
const buyHtml = readFileSync(join(publicDir, "buy-widget.html"), "utf8");

// Every widget uses the same CSP: Google Fonts hosts Inter (the WSC brand
// typeface). CSS comes from fonts.googleapis.com, font files from
// fonts.gstatic.com; both need allowlisting.
const CSP_DOMAINS = ["https://fonts.googleapis.com", "https://fonts.gstatic.com"];

function contentsFor(uri: string, html: string, description: string) {
  return {
    contents: [
      {
        uri,
        mimeType: RESOURCE_MIME_TYPE,
        text: html,
        _meta: {
          ui: {
            csp: { resourceDomains: CSP_DOMAINS, connectDomains: [] },
          },
          "openai/widgetDescription": description,
        },
      },
    ],
  };
}

export function registerWidgets(server: McpServer) {
  registerAppResource(
    server,
    "WSC 2026 Schedule",
    SCHEDULE_WIDGET_URI,
    { description: "The Web Summer Camp 2026 JavaScript track schedule." },
    async () =>
      contentsFor(
        SCHEDULE_WIDGET_URI,
        scheduleHtml,
        "An editorial, day-grouped view of the Web Summer Camp 2026 JavaScript track schedule.",
      ),
  );

  registerAppResource(
    server,
    "WSC 2026 Talk detail",
    TALK_WIDGET_URI,
    { description: "A single-session detail card with speaker, time, and abstract." },
    async () =>
      contentsFor(
        TALK_WIDGET_URI,
        talkHtml,
        "Detail view for one Web Summer Camp 2026 session — speaker, time, abstract, and a buy-your-ticket CTA.",
      ),
  );

  registerAppResource(
    server,
    "WSC 2026 Buy",
    BUY_WIDGET_URI,
    { description: "The ticket buy screen — early bird and standard tiers." },
    async () =>
      contentsFor(
        BUY_WIDGET_URI,
        buyHtml,
        "A focused buy screen for a Web Summer Camp 2026 ticket. Two tier cards; celebratory confirmation once the purchase lands.",
      ),
  );

  // Historical URIs → current HTML. Any cached tool descriptor still resolves.
  for (const uri of SCHEDULE_LEGACY) {
    registerAppResource(
      server,
      "WSC 2026 Schedule (alias)",
      uri,
      { description: "Alias for the current schedule widget." },
      async () => contentsFor(uri, scheduleHtml, "Alias for the current schedule widget."),
    );
  }
  for (const uri of TALK_LEGACY) {
    registerAppResource(
      server,
      "WSC 2026 Talk (alias)",
      uri,
      { description: "Alias for the current talk widget." },
      async () => contentsFor(uri, talkHtml, "Alias for the current talk widget."),
    );
  }
  for (const uri of BUY_LEGACY) {
    registerAppResource(
      server,
      "WSC 2026 Buy (alias)",
      uri,
      { description: "Alias for the current buy widget." },
      async () => contentsFor(uri, buyHtml, "Alias for the current buy widget."),
    );
  }
}

// Back-compat exports for anywhere that still imports WIDGET_URI /
// registerScheduleWidget from earlier checkpoints.
export const WIDGET_URI = SCHEDULE_WIDGET_URI;
export const registerScheduleWidget = registerWidgets;
