/** HTTP surface: health, the biller desk, the relayer, the chain state and the hosted bot's webhook. */
import { waitUntil } from "@vercel/functions";
import type { Bot } from "grammy";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { addresses, naira } from "@earnmark/shared";
import { categoryId, earmarkAbi } from "@earnmark/shared/protocol";
import { getAddress, isAddress, type Address } from "viem";
import { agentFor, allow, linkCode, signedBy } from "./accounts";
import { buyBill, payAddress, payBill } from "./agent";
import { MAX_NAIRA, findBill, isBiller, issueBill } from "./bills";
import { billerRoutes } from "./biller";
import { createBot, webhookSecret } from "./bot";
import { SENDER, account, pub, send, tokenAbi } from "./chain";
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

/** Test money for a new account: enough for a couple of small bills (₦3,000 at the demo rate). */
const STARTER = 25_000n;
const starting = new Map<Address, Promise<unknown>>();
const body = (c: any) => c.req.json().catch(() => ({}));
const no = (c: any, error: string, status = 422) => c.json({ ok: false, error }, status);

app.post("/start", async (c) => {
  const { address } = await body(c);
  if (!isAddress(address ?? "")) return no(c, "BadRequest", 400);
  const who = getAddress(address);
  const running = starting.get(who);
  if (running) return c.json(await running);

  const task = (async () => {
    const balance = (a: Address) => pub.readContract({ address: addresses.tusd8, abi: tokenAbi, functionName: "balanceOf", args: [a] });
    const potted = await Promise.all(
      ["SCHOOL", "HEALTH", "CASH"].map((cat) =>
        pub.readContract({ address: addresses.earmark, abi: earmarkAbi, functionName: "pots", args: [who, categoryId(cat as "CASH")] }),
      ),
    );
    if ((await balance(who)) > 0n || potted.some((p) => (p as bigint) > 0n)) return { ok: false, error: "AlreadyStarted" };
    const relayer = account("RELAYER");
    if ((await balance(relayer.address)) < STARTER) return { ok: false, error: "OutOfTestMoney" };
    if (!allow("starter", 10)) return { ok: false, error: "TooManyRequests" };
    const { hash, ok } = await send(relayer, { address: addresses.tusd8, abi: tokenAbi, functionName: "transfer", args: [who, STARTER] });
    return ok ? { ok: true, hash } : { ok: false, error: "Reverted" };
  })();
  starting.set(who, task);
  try {
    return c.json(await task);
  } finally {
    starting.delete(who);
  }
});

/** A Telegram link that connects the family chat to this account. */
app.post("/link", async (c) => {
  const { sender, signature } = await body(c);
  if (!isAddress(sender ?? "")) return no(c, "BadRequest", 400);
  if (!(await signedBy(sender, `Earnmark: connect Telegram to ${getAddress(sender)}`, signature))) return no(c, "BadSignature");
  return c.json({ ok: true, url: `https://t.me/earnmark_bot?start=${linkCode(sender)}`, agent: agentFor(sender).address });
});

/** The demo biller's desk issues a bill. A real deployment would require the biller to sign in. */
app.post("/issue", async (c) => {
  const { biller, amount } = await body(c);
  const value = Math.floor(Number(amount));
  if (!isBiller(String(biller)) || !(value >= 100 && value <= MAX_NAIRA)) return no(c, "BadRequest", 400);
  const bill = issueBill(biller, value);
  return c.json({ ok: true, bill, amount: naira(bill.units) });
});

/** The sender asks their agent from the web: pay a bill by reference, or (to test it) a bare address. */
app.post("/pay", async (c) => {
  const { sender, target, signature } = await body(c);
  if (!isAddress(sender ?? "") || typeof target !== "string") return no(c, "BadRequest", 400);
  const who = getAddress(sender);
  if (!(await signedBy(who, `Earnmark: ask my agent to pay ${target} (${who})`, signature))) return no(c, "BadSignature");
  if (!allow(`pay:${who}`, 10)) return no(c, "TooManyRequests", 429);

  if (isAddress(target, { strict: false })) {
    return c.json({ ok: true, outcome: await payAddress(target.toLowerCase() as Address, who) });
  }
  const demo = findBill(target);
  if (!demo) return no(c, "UnknownBill");
  const signed = await buyBill(demo, who);
  return c.json({ ok: true, outcome: await payBill(signed.bill, signed.signature) });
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
