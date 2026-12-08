/**
 * Submits what the sender signed. The contract checks every signature, so the relayer has no power
 * over the money: it only pays the gas.
 */
import { isAddress, type Hex } from "viem";
import { agentFor, allow, ensureGas, isDemoSender } from "./accounts";
import { account, earmark, refusalOf, send, type Call } from "./chain";

type Body = Record<string, any>;

const calls: Record<string, (b: Body) => Call> = {
  deposit: ({ deposit: d, sig }) =>
    earmark("deposit", [
      {
        from: d.from,
        categories: d.categories,
        amounts: d.amounts.map(BigInt),
        salt: d.salt,
        validAfter: BigInt(d.validAfter),
        validBefore: BigInt(d.validBefore),
      },
      sig,
    ]),
  grant: (b) =>
    earmark("grantMandate", [b.sender, b.agent, b.categories, BigInt(b.perBillCap), BigInt(b.expiry), BigInt(b.nonce), b.sig]),
  revoke: (b) => earmark("revokeMandate", [b.sender, b.agent, BigInt(b.nonce), b.sig]),
  approve: (b) => earmark("approveBill", [b.sender, b.billId, BigInt(b.nonce), b.sig]),
  reject: (b) => earmark("rejectBill", [b.sender, b.billId, BigInt(b.nonce), b.sig]),
  withdraw: (b) => earmark("withdraw", [b.sender, b.category, BigInt(b.amount), BigInt(b.nonce), b.sig]),
};

export type RelayResult = { ok: true; hash: Hex } | { ok: false; error: string };

// The same signature always gets the same answer: a retry never sends a second transaction.
const seen = new Map<string, Promise<RelayResult>>();

export function relay(action: string, body: Body): Promise<RelayResult> {
  const build = Object.hasOwn(calls, action) ? calls[action] : undefined;
  if (!build) return Promise.resolve({ ok: false, error: "UnknownAction" });

  const from = String(action === "deposit" ? body.deposit?.from : body.sender);
  if (!isAddress(from)) return Promise.resolve({ ok: false, error: "BadRequest" });

  const key = `${action}:${body.sig}`;
  const known = seen.get(key);
  if (known) return known;

  const result = (async (): Promise<RelayResult> => {
    const call = build(body);
    const relayer = account("RELAYER");
    const refusal = await refusalOf(relayer.address, call);
    // A bad signature fails the simulation above, so it costs no gas. Valid ones are still rate limited.
    if (refusal) return { ok: false, error: refusal };
    if (!isDemoSender(from) && !allow(`relay:${from}`, 20)) return { ok: false, error: "TooManyRequests" };
    const { hash, ok } = await send(relayer, call);
    if (ok && action === "grant") await ensureGas(agentFor(from).address);
    return ok ? { ok: true, hash } : { ok: false, error: "Reverted" };
  })();
  seen.set(key, result);
  // A network failure may be retried; a mined result may not.
  result.catch(() => seen.delete(key));
  return result;
}
