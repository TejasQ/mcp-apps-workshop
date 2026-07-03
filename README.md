# MCP Apps Workshop — Web Summer Camp 2026 schedule

A reference implementation for the workshop **"Building MCP Apps: Branded
Experiences Inside ChatGPT"** — a full ChatGPT app built on the [OpenAI
Apps SDK][sdk] (which rides on top of the [Model Context Protocol][mcp]).

The finished app surfaces the [Web Summer Camp 2026][wsc] JavaScript track
schedule inside ChatGPT and lets attendees buy a conference ticket, all
through natural language.

> This repo is the workshop **answer key**. Each block has a matching
> `checkpoint/0N` branch — check out that branch to see the finished state
> after block *N*, or diff against the previous branch to see exactly
> what changed.

## What you'll build

By the end you have an MCP server that ChatGPT talks to over HTTP, exposing:

| Tool             | Kind     | What it does                                                     |
| ---------------- | -------- | ---------------------------------------------------------------- |
| `list_talks`     | data     | Returns the schedule as JSON so the model can answer questions.  |
| `render_schedule`| render   | Same data, but attaches a widget so ChatGPT paints the UI.       |
| `buy_ticket`     | mutation | Buys an early-bird or standard pass. OAuth-gated in production.  |

…and a widget rendered inside ChatGPT that groups the schedule by day,
highlights time slots with tabular numerals, and swaps a **Buy ticket**
CTA for a **You're going ✓** confirmation once the mutation lands.

## Workshop map

| Block | Focus                             | Branch            | Command                       |
| ----- | --------------------------------- | ----------------- | ----------------------------- |
| 1     | Warmup + environment gate         | `checkpoint/01`   | `npm run warmup`              |
| 2     | Build the MCP server              | `checkpoint/02`   | `npm run dev`                 |
| 3     | Connect to ChatGPT via ngrok      | `checkpoint/03`   | `ngrok http 8787`             |
| 4     | Ship the widget                   | `checkpoint/04`   | `npm run dev` + reload app    |
| 5     | Add the `buy_ticket` mutation     | `checkpoint/05`   | `npm run dev` + reload app    |
| 6     | OAuth for the mutation            | `main`            | `AUTH_MODE=oauth npm run dev` |

## Quickstart

```bash
nvm use              # Node 20+
npm install
cp .env.example .env # OPENROUTER_API_KEY unlocks block-1 warmup
npm run doctor       # verifies Node, ngrok, and that the server boots
npm run warmup       # first block — stream tokens from an LLM
```

Then jump to a checkpoint:

```bash
git checkout checkpoint/02   # or 03, 04, 05, or main for the full app
npm run dev
```

Everything runs with **zero secrets** by default (`AUTH_MODE=noauth`).
OAuth is strictly additive — set `AUTH_MODE=oauth` plus the `IDP_*` env
vars from `.env.example` to switch it on.

## Repo layout

```
server/           MCP server
  index.ts        HTTP entry, mounts POST /mcp
  http.ts         CORS + JSON helpers
  store.ts        In-memory data + seed
  schemas.ts      Zod schemas shared across tools
  widget.ts       Registers the widget as an MCP App resource
  tools/          One file per tool
  auth/           JWKS Bearer verification (checkpoint/06)
web/
  public/         The widget HTML — served to ChatGPT as-is
scripts/
  doctor.ts       Pre-flight environment check
warmup.ts         Block-1 streaming warmup
```

## Documentation index

- [Connect to ChatGPT](#connect-to-chatgpt) — the ngrok + Developer Mode flow (block 3)
- [How the widget talks to the server](#how-the-widget-talks-to-the-server) — `window.openai`, `openai:set_globals`, and the mutation loop (block 4/5)
- [The OAuth path](#the-oauth-path) — 8 steps from `noauth` to a real IdP (block 6)
- [Troubleshooting](#troubleshooting) — 502s, cached widgets, missing tools

The [Apps SDK is in preview][sdk] and moves fast. If anything below
diverges from the docs, follow the docs and open an issue on this repo.

[sdk]: https://developers.openai.com/apps-sdk
[mcp]: https://modelcontextprotocol.io
[wsc]: https://websummercamp.com/2026/program/js
