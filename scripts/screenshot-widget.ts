/**
 * Render the widget with mocked host data using headless Chrome and save a
 * PNG next to it. Used during development to verify the widget looks right
 * without needing to round-trip through ChatGPT.
 *
 *   npx tsx scripts/screenshot-widget.ts [light|dark]
 *
 * The script calls the real MCP server locally to get the same
 * structuredContent ChatGPT would receive, then injects it into the widget
 * as `window.openai.toolOutput`.
 */

import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const theme = (process.argv[2] ?? "light") as "light" | "dark";
const withTicket = process.argv.includes("--with-ticket");
const suffix = withTicket ? "-purchased" : "";
const outFile = join(process.cwd(), `widget-preview-${theme}${suffix}.png`);

const widgetHtml = readFileSync("web/public/schedule-widget.html", "utf8");

// Spin up the server on a scratch port and call render_schedule so the
// preview always reflects the real tool response shape.
const PORT = 8791;
const server = spawn("npx", ["tsx", "server/index.ts"], {
  env: { ...process.env, PORT: String(PORT), AUTH_MODE: "noauth" },
  stdio: ["ignore", "pipe", "pipe"],
});
let bootLog = "";
server.stdout.on("data", (b) => (bootLog += b.toString()));
server.stderr.on("data", (b) => (bootLog += b.toString()));

async function callTool(name: string, args: Record<string, unknown>) {
  const res = await fetch(`http://localhost:${PORT}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Math.floor(Math.random() * 1e6),
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  const body = (await res.json()) as any;
  return body.result.structuredContent;
}

async function fetchToolOutput() {
  const deadline = Date.now() + 6000;
  while (!/listening/i.test(bootLog) && Date.now() < deadline) await sleep(100);
  if (withTicket) {
    // Pretend a purchase has already happened, so we render the confirmation state.
    return await callTool("buy_ticket", { tier: "earlybird", attendeeName: "Tejas Kumar" });
  }
  return await callTool("render_schedule", {});
}

try {
  const toolOutput = await fetchToolOutput();

  const mock = `<script>
    window.openai = {
      theme: ${JSON.stringify(theme)},
      displayMode: "inline",
      toolOutput: ${JSON.stringify(toolOutput)},
      callTool: async () => ({}),
      sendFollowUpMessage: async () => {},
      setWidgetState: () => {},
    };
  </script>`;

  const previewed = widgetHtml.replace(/<head>/, `<head>${mock}`);
  const tmp = mkdtempSync(join(tmpdir(), "widget-preview-"));
  const previewPath = join(tmp, "index.html");
  writeFileSync(previewPath, previewed);

  const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  execFileSync(
    chrome,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-color-profile=srgb",
      "--window-size=780,1400",
      "--default-background-color=00000000",
      `--screenshot=${outFile}`,
      `file://${previewPath}`,
    ],
    { stdio: "inherit" },
  );
  rmSync(tmp, { recursive: true, force: true });
  console.log(`\nwrote ${outFile}\n`);
} finally {
  server.kill("SIGTERM");
}
