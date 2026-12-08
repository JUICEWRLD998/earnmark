import { Bot, GrammyError, HttpError } from "grammy";
import { billers, categoryLabel, demoBills, naira, startingPots, type Category } from "@earnmark/shared";

const PREVIEW = "Preview: sample data. Payments from this chat are not connected to the chain yet.";

export function createBot(token: string): Bot {
  const bot = new Bot(token);

  bot.command("start", (ctx) =>
    ctx.reply(
      [
        "Earnmark family agent.",
        "I can pay a school or hospital only against a bill they signed. I cannot send money to anyone else.",
        "",
        "/pots shows what is set aside. /pay shows the open bills.",
        "",
        PREVIEW,
      ].join("\n"),
    ),
  );

  bot.command("pots", (ctx) => {
    const lines = (Object.keys(startingPots) as Category[]).map(
      (c) => `${categoryLabel[c]}: ${naira(startingPots[c])} (demo rate)`,
    );
    return ctx.reply([...lines, "", PREVIEW].join("\n"));
  });

  bot.command("pay", (ctx) => {
    const lines = demoBills.map((b) => `${b.ref} · ${billers[b.biller].name} (demo biller) · ${naira(b.units)} (demo rate)`);
    return ctx.reply([...lines, "", PREVIEW].join("\n"));
  });

  bot.on("message", (ctx) => ctx.reply(`I cannot read that yet. Try /pots or /pay.\n\n${PREVIEW}`));

  bot.catch((err) => {
    const e = err.error;
    if (e instanceof GrammyError) console.error("Telegram refused the request:", e.description);
    else if (e instanceof HttpError) console.error("Could not contact Telegram");
    else console.error("Bot error:", e);
  });

  return bot;
}
