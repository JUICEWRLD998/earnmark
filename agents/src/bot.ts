/** The family chat. Anyone can ask it anything; Earnmark.sol decides what moves. */
import { createHash } from "node:crypto";
import { billers, categoryLabel, demoBills, naira, refusalText, tusd8, txUrl, type Category, type DemoBill } from "@earnmark/shared";
import type { Address } from "viem";
import { Bot, GrammyError, HttpError, InlineKeyboard, type Context } from "grammy";
import { isDemoSender, linkCode, senderFromCode } from "./accounts";
import { buyBill, payAddress, payBill, type Outcome } from "./agent";
import { findBill } from "./bills";
import { SENDER } from "./chain";
import { plan, readBillPhoto } from "./llm";
import { readState } from "./state";

const family = new Set((process.env.FAMILY_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean));

// A refusal on chain costs gas, so one chat cannot ask for them without end.
const attempts = new Map<number, number[]>();
function allowAttempt(chat: number): boolean {
  const recent = (attempts.get(chat) ?? []).filter((t) => Date.now() - t < 3_600_000);
  if (recent.length >= 5) return false;
  attempts.set(chat, [...recent, Date.now()]);
  return true;
}

const reason = (name: string) => (refusalText as Record<string, string>)[name] ?? `The contract refused (${name}).`;
const link = (hash?: string) => (hash ? `\n${txUrl(hash)}` : "");

/**
 * Which account this chat acts for. The link is kept in the chat itself, as a pinned message carrying a code
 * only this service can make. A chat with no link uses the demo account.
 */
async function accountOf(ctx: Context): Promise<Address> {
  const chat = await ctx.getChat();
  const code = chat.pinned_message?.text?.match(/\b[0-9a-f]{60}\b/)?.[0];
  return (code && senderFromCode(code)) || SENDER;
}

function describe(outcome: Outcome, sender: Address = SENDER): string {
  if (outcome.kind === "paid") return `Paid.${link(outcome.hash)}`;
  if (outcome.kind === "pending") return `${reason(outcome.reason)}\nI've asked ${isDemoSender(sender) ? "Ngozi" : "you"} to approve it in the app.${link(outcome.hash)}`;
  return `Refused. ${reason(outcome.reason)}${link(outcome.hash)}`;
}

async function potsText(sender: Address) {
  const { pots, mandate } = await readState(sender);
  const lines = Object.entries(pots).map(([c, units]) => `${categoryLabel[c as Category]}: ${naira(units)} (demo rate)`);
  return [...lines, "", `Agent permission: ${mandate.status}`].join("\n");
}

/** Buy the signed bill from the biller and show what the biller itself says is owed. */
async function offer(ctx: Context, demo: DemoBill, seenNgn?: number) {
  const signed = await buyBill(demo, await accountOf(ctx));
  const lines = [
    `${billers[demo.biller].name} · verified · demo biller`,
    `Bill ${demo.ref}: ${demo.item}`,
    `${naira(demo.units)} (demo rate) = ${tusd8(demo.units)}, from the ${categoryLabel[demo.category]} pot`,
    `Signed bill bought for 0.002 tUSD8${link(signed.feeTx)}`,
  ];
  if (seenNgn !== undefined && naira(demo.units) !== `₦${seenNgn.toLocaleString("en-NG")}`) {
    lines.push("", `The photo says ₦${seenNgn.toLocaleString("en-NG")}. The biller signed ${naira(demo.units)}. Check before you pay.`);
  }
  await ctx.reply(lines.join("\n"), { reply_markup: new InlineKeyboard().text("Pay", `pay:${demo.ref}`) });
}

const find = findBill;

/** Telegram sends this back in a header, so only Telegram can drive the hosted bot. */
export const webhookSecret = (token: string) => createHash("sha256").update(`earnmark-webhook:${token}`).digest("hex");

export function createBot(token: string): Bot {
  const bot = new Bot(token);
  const isFamily = (id?: number) => !family.size || family.has(String(id));

  bot.command("start", async (ctx) => {
    const payload = ctx.match.trim();
    if (payload === "demo") {
      await ctx.unpinAllChatMessages().catch(() => {});
      return void (await ctx.reply("This chat now uses the demo account (Ngozi)."));
    }
    if (payload.startsWith("bill_")) {
      const demo = find(payload.slice(5));
      return demo ? offer(ctx, demo) : void (await ctx.reply("I do not know that bill."));
    }
    const linked = senderFromCode(payload);
    if (linked) {
      const sent = await ctx.reply(`Connected to your Earnmark account ${linked.slice(0, 6)}…${linked.slice(-4)}. Keep this message pinned.\n${linkCode(linked)}`);
      await ctx.unpinAllChatMessages().catch(() => {});
      await ctx.api.pinChatMessage(ctx.chat.id, sent.message_id, { disable_notification: true });
      return void (await ctx.reply("I can pay your school and hospital bills within the limits you signed. Send a bill photo or its reference."));
    }
    await ctx.reply(
      [
        "Earnmark family agent.",
        "I can pay a school or hospital only against a bill they signed. I cannot send money to anyone else.",
        "",
        "Send a photo of a bill or its reference, or use /pay. /pots shows what is set aside.",
      ].join("\n"),
    );
  });

  bot.command(["pots", "status"], async (ctx) => {
    await ctx.reply(await potsText(await accountOf(ctx)));
  });

  bot.command("pay", async (ctx) => {
    const keyboard = new InlineKeyboard();
    for (const b of demoBills) keyboard.text(`${b.ref} · ${naira(b.units)}`, `open:${b.ref}`).row();
    await ctx.reply("Open bills (demo billers, demo rate):", { reply_markup: keyboard });
  });

  bot.callbackQuery(/^(open|pay):(.+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const sender = await accountOf(ctx);
    if (isDemoSender(sender) && !isFamily(ctx.from.id)) return void (await ctx.reply("Only family members can pay bills here."));
    const [, action, ref] = ctx.match as RegExpMatchArray;
    const demo = find(ref);
    if (!demo) return void (await ctx.reply("I do not know that bill."));
    if (action === "open") return offer(ctx, demo);
    await ctx.replyWithChatAction("typing");
    const signed = await buyBill(demo, sender);
    await ctx.reply(describe(await payBill(signed.bill, signed.signature), sender));
  });

  bot.on("message:photo", async (ctx) => {
    if (isDemoSender(await accountOf(ctx)) && !isFamily(ctx.from?.id)) return void (await ctx.reply("Only family members can pay bills here."));
    await ctx.reply("Reading the bill…");
    const file = await ctx.getFile();
    // This URL holds the bot token: never log it.
    const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`).catch(() => null);
    if (!res?.ok) return void (await ctx.reply("I could not download that photo. Send it again."));
    const photo = await readBillPhoto(Buffer.from(await res.arrayBuffer()));
    const demo = find(photo.reference);
    if (!demo) {
      return void (await ctx.reply(
        `I read ${photo.billerName || "a biller"}, reference ${photo.reference}. I have no verified biller with a signed bill for that, so I will not pay it.`,
      ));
    }
    await offer(ctx, demo, photo.amountNgn);
  });

  bot.on("message:text", async (ctx) => {
    const intent = await plan(ctx.message.text);
    if (intent.action === "pots") return void (await ctx.reply(await potsText(await accountOf(ctx))));
    if (intent.action === "pay_bill") {
      const demo = find(intent.reference);
      return demo ? offer(ctx, demo) : void (await ctx.reply("I do not know that bill."));
    }
    if (intent.action === "pay_address") {
      if (!allowAttempt(ctx.chat.id)) return void (await ctx.reply(`Refused. ${refusalText.NotAVerifiedBiller}`));
      await ctx.reply("Trying that payment…");
      const sender = await accountOf(ctx);
      const outcome = await payAddress(intent.address, sender);
      return void (await ctx.reply(`${describe(outcome, sender)}\nI can only pay a verified biller against a bill they signed.`));
    }
    await ctx.reply("Send a photo of a bill, or use /pay or /pots.");
  });

  bot.catch(async (err) => {
    const e = err.error;
    if (e instanceof GrammyError) console.error("Telegram refused the request:", e.description);
    else if (e instanceof HttpError) console.error("Could not contact Telegram");
    else console.error("Bot error:", (e as Error).message?.split("\n")[0]);
    await err.ctx.reply("That did not go through. Nothing was paid unless you see a transaction link.").catch(() => {});
  });

  return bot;
}
