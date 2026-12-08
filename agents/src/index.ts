import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { createBot } from "./bot";

const app = new Hono();
app.get("/health", (c) => c.text("ok"));

serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 8787) }, (info) => {
  console.log(`agents listening on http://localhost:${info.port}`);
});

const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
if (!token) {
  console.log("TELEGRAM_BOT_TOKEN is not set: bot is off.");
} else {
  // Never print the error object here: grammY request errors can carry the URL, which holds the token.
  createBot(token)
    .start({ onStart: (me) => console.log(`bot @${me.username} is polling`) })
    .catch((e: unknown) => {
      const code = (e as { error?: { code?: string } })?.error?.code ?? (e as { description?: string })?.description;
      console.error(`bot could not start: ${code ?? "Telegram is unreachable"}`);
    });
}
