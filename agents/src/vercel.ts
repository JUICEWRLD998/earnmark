/** Hosted entry: the same HTTP app, run as one Vercel function. The bot arrives by webhook (see app.ts). */
import { app } from "./app";

export default { fetch: app.fetch };
