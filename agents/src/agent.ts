/**
 * The family agent's actions. It is allowed to be wrong or fooled: Earnmark.sol decides what moves.
 */
import { addresses, demoBills, type DemoBill } from "@earnmark/shared";
import { CHAIN_ID, categoryId, reputationAbi, tokenDomain, transferTypes, type Bill } from "@earnmark/shared/protocol";
import { keccak256, stringToHex, toHex, type Abi, type Address, type Hex } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { agentFor, ensureGas } from "./accounts";
import { BILL_FEE, billerRoutes } from "./biller";
import { SENDER, account, earmark, refusalOf, send } from "./chain";

export interface SignedBill {
  demo: DemoBill;
  bill: Bill;
  signature: Hex;
  /** The x402 payment that bought the bill. */
  feeTx: Hex;
}

const bought = new Map<string, SignedBill>();

/** Buy the signed bill from the biller over x402. Cached, so one bill is bought once. */
export async function buyBill(demo: DemoBill, payer: Address = SENDER): Promise<SignedBill> {
  const cacheKey = `${payer}:${demo.ref}`;
  const cached = bought.get(cacheKey);
  if (cached) return cached;

  const path = `/${demo.biller}/bill/${demo.ref}?payer=${payer}`;
  const asked = await billerRoutes.request(path);
  if (asked.status !== 402) throw new Error(`expected a payment request, got ${asked.status}`);
  const [need] = ((await asked.json()) as any).accepts;
  if (BigInt(need.maxAmountRequired) > BILL_FEE) throw new Error("biller asks more than the bill fee");

  const agent = account("AGENT");
  const message = {
    from: agent.address,
    to: need.payTo as Address,
    value: BigInt(need.maxAmountRequired),
    validAfter: 0n,
    validBefore: BigInt(Math.floor(Date.now() / 1000) + 600),
    nonce: keccak256(generatePrivateKey()),
  };
  const signature = await agent.signTypedData({ domain: tokenDomain, types: transferTypes, primaryType: "TransferWithAuthorization", message });
  const authorization = {
    ...message,
    value: message.value.toString(),
    validAfter: "0",
    validBefore: message.validBefore.toString(),
  };
  const header = Buffer.from(
    JSON.stringify({ x402Version: 1, scheme: "exact", network: `aevum-${CHAIN_ID}`, payload: { signature, authorization } }),
  ).toString("base64");

  const paid = await billerRoutes.request(path, { headers: { "X-PAYMENT": header } });
  const body = (await paid.json()) as any;
  if (!paid.ok) throw new Error(`biller refused the payment: ${body.error}`);
  const receipt = JSON.parse(Buffer.from(paid.headers.get("X-PAYMENT-RESPONSE")!, "base64").toString("utf8"));
  const b = body.bill;
  const signed: SignedBill = {
    demo,
    bill: { ...b, billerAgentId: BigInt(b.billerAgentId), amount: BigInt(b.amount), expiry: BigInt(b.expiry) },
    signature: body.signature,
    feeTx: receipt.transaction,
  };
  bought.set(cacheKey, signed);
  return signed;
}

export type Outcome =
  | { kind: "paid"; hash: Hex; feedbackTx?: Hex }
  | { kind: "pending"; hash: Hex; reason: string }
  | { kind: "refused"; reason: string; hash?: Hex };

/** Refusals the sender can overrule by signing an approval. */
const NEEDS_SENDER = new Set(["OverPerBillCap", "CategoryNotInMandate", "InsufficientPot"]);
/** Refusals worth putting on chain, so anyone can check them on the explorer. */
const SHOW_ON_CHAIN = new Set(["NotAVerifiedBiller", "MandateRevokedError", "BadBillerSignature"]);

/** Refusals since the service started, newest first. Each one links to its mined transaction. */
export const refusals: { sender: Address; address: Address; reason: string; hash: Hex; at: number }[] = [];

export async function payBill(bill: Bill, signature: Hex): Promise<Outcome> {
  const agent = agentFor(bill.payer);
  await ensureGas(agent.address);
  const call = earmark("payBill", [bill, signature]);
  const refusal = await refusalOf(agent.address, call);

  if (!refusal) {
    const { hash, ok } = await send(agent, call);
    if (!ok) return { kind: "refused", reason: "Reverted", hash };
    return { kind: "paid", hash, feedbackTx: await rate(bill, hash) };
  }
  if (NEEDS_SENDER.has(refusal)) {
    const ask = earmark("requestApproval", [bill, signature]);
    const blocked = await refusalOf(agent.address, ask);
    if (blocked) return { kind: "refused", reason: blocked };
    const { hash } = await send(agent, ask);
    return { kind: "pending", hash, reason: refusal };
  }
  if (!SHOW_ON_CHAIN.has(refusal)) return { kind: "refused", reason: refusal };
  // An explicit gas limit skips the wallet's own check, so the refusal is mined with status 0.
  const { hash } = await send(agent, call, 400_000n);
  refusals.unshift({ sender: bill.payer, address: bill.biller, reason: refusal, hash, at: Date.now() });
  refusals.splice(10);
  return { kind: "refused", reason: refusal, hash };
}

/** ERC-8004 feedback for the biller. A failure here must never hide a payment that already happened. */
async function rate(bill: Bill, payment: Hex): Promise<Hex | undefined> {
  try {
    const { hash, ok } = await send(account("RELAYER"), {
      address: addresses.reputation,
      abi: reputationAbi as Abi,
      functionName: "giveFeedback",
      args: [bill.billerAgentId, 1n, 0, "bill-paid", "", "", "", payment],
    });
    return ok ? hash : undefined;
  } catch (e) {
    console.error("feedback not recorded:", (e as Error).message.split("\n")[0]);
    return undefined;
  }
}

/**
 * Someone asks for money to be sent to a bare address. The agent really tries it: it writes the bill
 * itself, because no biller signed one. The contract refuses.
 */
export async function payAddress(address: Address, sender: Address = SENDER): Promise<Outcome> {
  const sample = demoBills[0];
  const bill: Bill = {
    billId: keccak256(toHex(`stranger:${sender}:${address}:${Date.now()}`)),
    biller: address,
    billerAgentId: 999n,
    payer: sender,
    category: categoryId(sample.category),
    amount: BigInt(sample.units),
    refHash: keccak256(stringToHex("no bill")),
    expiry: BigInt(Math.floor(Date.now() / 1000) + 3600),
  };
  return payBill(bill, await agentFor(sender).sign({ hash: bill.billId }));
}
