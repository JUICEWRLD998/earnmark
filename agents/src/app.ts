/** HTTP surface: health, the biller desk, the relayer, the chain state and the hosted bot's webhook. */
import { waitUntil } from "@vercel/functions";
import type { Bot } from "grammy";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { isAddress } from "viem";
import { billerRoutes } from "./biller";
import { createBot, webhookSecret } from "./bot";
import { SENDER } from "./chain";
import { relay } from "./relayer";
import { readState } from "./state";

export const app = new Hono();
app.use("*", cors({ origin: "*", exposeHeaders: ["X-PAYMENT-RESPONSE"] }));

app.get("/health", (c) => c.text("ok"));
app.route("/biller", billerRoutes);

app.get("/state", async (c) => {
  const sender = c.req.query("sender") ?? SENDER;
  if (!isAddress(sender)) return c.json({ error: "bad sender" }, 400);
  return c.json(await readState(sender));
});

app.post("/relay/:action", async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ ok: false, error: "BadRequest" }, 400);
  const result = await relay(c.req.param("action"), body);
  return c.json(result, result.ok ? 200 : 422);
});

let bot: Promise<Bot> | undefined;

// Telegram calls this when hosted. We answer at once and finish the work after the response,
// because a payment takes longer than Telegram is willing to wait.
app.post("/telegram", async (c) => {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return c.text("bot is off", 404);
  if (c.req.header("x-telegram-bot-api-secret-token") !== webhookSecret(token)) return c.text("no", 401);
  const update = await c.req.json();
  bot ??= (async () => {
    const made = createBot(token);
    await made.init();
    return made;
  })();
  waitUntil(
    bot
      .then((b) => b.handleUpdate(update))
      // handleUpdate skips bot.catch, and the error may carry the token URL: log the first line only.
      .catch((e: Error) => {
        bot = undefined;
        console.error("update failed:", e.name);
      }),
  );
  return c.text("ok");
});

app.onError((e, c) => {
  console.error("request failed:", e.message.split("\n")[0]);
  return c.json({ ok: false, error: "ServiceError" }, 500);
});
