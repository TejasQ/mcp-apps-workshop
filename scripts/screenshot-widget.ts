/**
 * Render any of the widgets with mocked host data using headless Chrome
 * and save a PNG next to it. Handy for iterating on the design without
 * round-tripping through ChatGPT.
 *
 *   npx tsx scripts/screenshot-widget.ts <name> [light|dark] [--purchased] [--speaker <q>]
 *
 * `name` is one of: schedule | talk | buy
 */

import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const rawArgs = process.argv.slice(2);
const positional = rawArgs.filter((a) => !a.startsWith("--"));
const which = (positional.find((a) => ["schedule", "talk", "buy"].includes(a)) ?? "schedule") as
  | "schedule"
  | "talk"
  | "buy";
const theme = (positional.find((a) => a === "light" || a === "dark") ?? "light") as "light" | "dark";
const purchased = rawArgs.includes("--purchased");
const speakerIdx = rawArgs.indexOf("--speaker");
const speaker = speakerIdx >= 0 ? rawArgs[speakerIdx + 1] : undefined;

const outFile = join(
  process.cwd(),
  `widget-preview-${which}-${theme}${purchased ? "-purchased" : ""}.png`,
);

const widgetFile = {
  schedule: "schedule-widget.html",
  talk: "talk-widget.html",
  buy: "buy-widget.html",
}[which];

const widgetHtml = readFileSync(`web/public/${widgetFile}`, "utf8");

const PORT = 8791;
const server = spawn("npx", ["tsx", "server/index.ts"], {
  env: { ...process.env, PORT: String(PORT), AUTH_MODE: "noauth" },
  stdio: ["ignore", "pipe", "pipe"],
});
let bootLog = "";
server.stdout.on("data", (b) => (bootLog += b.toString()));
server.stderr.on("data", (b) => (bootLog += b.toString()));

async function callTool(name: string, argsObj: Record<string, unknown>) {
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
      params: { name, arguments: argsObj },
    }),
  });
  const body = (await res.json()) as any;
  return body.result.structuredContent;
}

async function fetchToolOutput() {
  const deadline = Date.now() + 6000;
  while (!/listening/i.test(bootLog) && Date.now() < deadline) await sleep(100);

  if (purchased) {
    await callTool("buy_ticket", { tier: "earlybird", attendeeName: "Tejas Kumar" });
  }
  switch (which) {
    case "schedule":
      return await callTool("render_schedule", {});
    case "talk":
      return await callTool("render_talk", { speaker: speaker ?? "Tejas" });
    case "buy":
      return await callTool("render_buy", {});
  }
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
  const height = which === "schedule" ? 1300 : which === "talk" ? 900 : 800;
  execFileSync(
    chrome,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-color-profile=srgb",
      `--window-size=780,${height}`,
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
