/**
 * The bills a demo biller will sign: the two seeded ones, plus any the biller issues from its desk.
 * An issued reference carries its amount and the biller's own check code, so changing the amount makes the
 * reference unknown. Nothing is stored.
 */
import { createHmac, randomBytes } from "node:crypto";
import { NGN_PER_TUSD8, demoBills, type Category, type DemoBill } from "@earnmark/shared";

type BillerId = DemoBill["biller"];

const kinds: Record<BillerId, { prefix: string; category: Category; item: string; key: string }> = {
  stlukes: { prefix: "SL", category: "HEALTH", item: "Hospital bill", key: "BILLER_STLUKES_KEY" },
  holychild: { prefix: "HC", category: "SCHOOL", item: "School bill", key: "BILLER_HOLYCHILD_KEY" },
};

export const MAX_NAIRA = 100_000;
export const isBiller = (id: string): id is BillerId => Object.hasOwn(kinds, id);

const check = (biller: BillerId, body: string) => {
  const secret = process.env[kinds[biller].key]?.trim();
  if (!secret) throw new Error(`${kinds[biller].key} is not set`);
  return createHmac("sha256", secret).update(body).digest("hex").slice(0, 4).toUpperCase();
};

export function issueBill(biller: BillerId, naira: number): DemoBill {
  const body = `${kinds[biller].prefix}-${naira}-${randomBytes(2).toString("hex").toUpperCase()}`;
  return findBill(`${body}${check(biller, body)}`)!;
}

export function findBill(reference: string): DemoBill | undefined {
  const ref = reference.trim().toUpperCase();
  const seeded = demoBills.find((b) => b.ref === ref);
  if (seeded) return seeded;

  const match = ref.match(/^((SL|HC)-(\d{3,6})-[0-9A-F]{4})([0-9A-F]{4})$/);
  if (!match) return undefined;
  const [, body, prefix, amount, code] = match;
  const biller = (Object.keys(kinds) as BillerId[]).find((id) => kinds[id].prefix === prefix)!;
  const naira = Number(amount);
  if (naira > MAX_NAIRA || check(biller, body) !== code) return undefined;
  const { category, item } = kinds[biller];
  return { ref, biller, category, item, units: Math.round((naira / NGN_PER_TUSD8) * 1e6) };
}
