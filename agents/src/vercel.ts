/** Hosted entry: the same HTTP app, run as one Vercel function. The bot arrives by webhook (see app.ts). */
import { getRequestListener } from "@hono/node-server";
import { app } from "./app";

export default getRequestListener(app.fetch);
