import { serve } from "@hono/node-server";
import { app } from "./app";
import { createBot } from "./bot";

serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 8787) }, (info) => {
  console.log(`agents listening on http://localhost:${info.port}`);
});

const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
if (!token) {
  console.log("TELEGRAM_BOT_TOKEN is not set: bot is off.");
} else {
  // Never print the error object here: grammY request errors can carry the URL, which holds the token.
  const bot = createBot(token);
  // Starting to poll would delete the hosted bot's webhook, so check for one first.
  bot.api
    .getWebhookInfo()
    .then((hook) => {
      if (hook.url) return console.log("The hosted bot is live (webhook set): local polling is off.");
      return bot.start({ onStart: (me) => console.log(`bot @${me.username} is polling`) });
    })
    .catch((e: unknown) => {
      const code = (e as { error?: { code?: string } })?.error?.code ?? (e as { description?: string })?.description;
      console.error(`bot could not start: ${code ?? "Telegram is unreachable"}`);
    });
}
