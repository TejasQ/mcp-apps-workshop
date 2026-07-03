/**
 * Block 1 — Async warmup.
 *
 * Streams tokens from an LLM to the terminal using `for await`. If you can see
 * words appear one at a time below, your Node install, TypeScript runner, and
 * network egress all work — you are ready for the rest of the workshop.
 *
 * Uses OpenRouter if OPENROUTER_API_KEY is set, otherwise OpenAI.
 */

const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY;
const OPENAI_KEY = process.env.OPENAI_API_KEY;
const MODEL = process.env.WARMUP_MODEL ?? (OPENROUTER_KEY ? "openai/gpt-4o-mini" : "gpt-4o-mini");

const endpoint = OPENROUTER_KEY
  ? "https://openrouter.ai/api/v1/chat/completions"
  : "https://api.openai.com/v1/chat/completions";

const apiKey = OPENROUTER_KEY ?? OPENAI_KEY;

if (!apiKey) {
  console.error(
    "\n  Set OPENROUTER_API_KEY (recommended) or OPENAI_API_KEY in your shell,\n  then re-run `npm run warmup`.\n",
  );
  process.exit(1);
}

const question = process.argv.slice(2).join(" ") ||
  "In two crisp sentences, tell me why a good conference schedule matters more than the talks themselves.";

async function* streamTokens(): AsyncGenerator<string> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...(OPENROUTER_KEY
        ? { "HTTP-Referer": "https://developers.openai.com/apps-sdk", "X-Title": "Apps SDK Workshop" }
        : {}),
    },
    body: JSON.stringify({
      model: MODEL,
      stream: true,
      messages: [{ role: "user", content: question }],
    }),
  });

  if (!res.ok || !res.body) {
    throw new Error(`${res.status} ${res.statusText}: ${await res.text()}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let idx: number;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      try {
        const token = JSON.parse(data)?.choices?.[0]?.delta?.content;
        if (token) yield token;
      } catch {
        /* keep-alives, ignore */
      }
    }
  }
}

console.log(`\n  \x1b[2m${MODEL}\x1b[0m\n`);
process.stdout.write("  ");
for await (const token of streamTokens()) {
  process.stdout.write(token);
}
process.stdout.write("\n\n");

export {};
