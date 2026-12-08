/** HTTP surface: health, the biller desk, the relayer and the chain state the web app reads. */
import { Hono } from "hono";
import { cors } from "hono/cors";
import { isAddress } from "viem";
import { billerRoutes } from "./biller";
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

app.onError((e, c) => {
  console.error("request failed:", e.message.split("\n")[0]);
  return c.json({ ok: false, error: "ServiceError" }, 500);
});
