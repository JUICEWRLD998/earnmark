// Point the Telegram bot at the hosted service.
// Usage: node --env-file=agents/.env tools/set-webhook.mjs https://your-agents.vercel.app   (or "off" for local polling)
import { createHash } from "node:crypto";

const token = process.env.TELEGRAM_BOT_TOKEN;
const url = process.argv[2];
if (!token || !url) throw new Error("need TELEGRAM_BOT_TOKEN and a service URL");

// The request URL holds the token, so never print it or a raw error.
const call = async (method, body) => {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return await res.json();
  } catch (e) {
    return { ok: false, description: e.cause?.code ?? "network error" };
  }
};

const secret = createHash("sha256").update(`earnmark-webhook:${token}`).digest("hex");
const set =
  url === "off"
    ? await call("deleteWebhook", {})
    : await call("setWebhook", { url: `${url.replace(//$/, "")}/telegram`, secret_token: secret, allowed_updates: ["message", "callback_query"] });
console.log(set.ok ? "done" : `failed: ${set.description}`);
const info = await call("getWebhookInfo", {});
console.log("webhook:", info.result?.url || "none", info.result?.last_error_message ?? "");
