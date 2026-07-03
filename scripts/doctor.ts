/**
 * `npm run doctor` — pre-flight check for the workshop environment.
 *
 * Verifies:
 *   1. Node ≥ 20
 *   2. ngrok is installed and prints its version
 *   3. The MCP server boots and responds to a POST /mcp initialize request
 *
 * Fails loudly with a fix hint for each broken check.
 */

import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

const exec = promisify(execFile);

const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;
const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const yellow = (s: string) => `\x1b[33m${s}\x1b[0m`;
const dot = { pass: green("●"), fail: red("●"), warn: yellow("●") };

let failed = 0;
let warned = 0;

function report(status: "pass" | "fail" | "warn", label: string, detail: string) {
  console.log(`  ${dot[status]} ${bold(label)}  ${dim(detail)}`);
  if (status === "fail") failed++;
  if (status === "warn") warned++;
}

console.log(`\n  ${bold("Apps SDK workshop — doctor")}\n`);

// --- 1. Node version ---
const [maj] = process.versions.node.split(".").map(Number);
if ((maj ?? 0) >= 20) {
  report("pass", "node", `v${process.versions.node}`);
} else {
  report("fail", "node", `v${process.versions.node} — need ≥ 20. Try \`nvm install 20\`.`);
}

// --- 2. ngrok ---
try {
  const { stdout } = await exec("ngrok", ["version"]);
  report("pass", "ngrok", stdout.trim().split("\n")[0] ?? "installed");
} catch {
  report(
    "warn",
    "ngrok",
    "not found. Install from https://ngrok.com/download (needed for block 3).",
  );
}

// --- 3. Boot server + curl /mcp ---
const serverEntry = join(process.cwd(), "server", "index.ts");
if (!existsSync(serverEntry)) {
  report(
    "warn",
    "mcp server",
    "server/index.ts does not exist yet — expected on checkpoint/01. Continue to checkpoint/02.",
  );
} else {
  const port = 8788; // avoid clashing with a dev server on 8787
  const child = spawn("npx", ["tsx", serverEntry], {
    env: { ...process.env, PORT: String(port), AUTH_MODE: "noauth" },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let bootLog = "";
  child.stdout.on("data", (b) => (bootLog += b.toString()));
  child.stderr.on("data", (b) => (bootLog += b.toString()));

  try {
    // Wait for the listen line, up to 6s.
    const deadline = Date.now() + 6000;
    while (!/listening/i.test(bootLog) && Date.now() < deadline) await sleep(100);
    if (!/listening/i.test(bootLog)) throw new Error("server never announced it was listening");

    const res = await fetch(`http://localhost:${port}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "doctor", version: "0.0.1" },
        },
      }),
    });

    if (!res.ok) throw new Error(`initialize returned ${res.status}`);
    report("pass", "mcp server", `POST /mcp initialize → ${res.status}`);
  } catch (err) {
    report("fail", "mcp server", `${(err as Error).message}\n${dim(bootLog.slice(-400))}`);
  } finally {
    child.kill("SIGTERM");
  }
}

console.log();
if (failed) {
  console.log(`  ${red("✗")} ${failed} check${failed === 1 ? "" : "s"} failed. Fix and re-run.\n`);
  process.exit(1);
}
console.log(
  `  ${green("✓")} ready${warned ? ` ${dim(`(${warned} warning${warned === 1 ? "" : "s"})`)}` : ""}\n`,
);
