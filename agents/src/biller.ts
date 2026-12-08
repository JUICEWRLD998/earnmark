/**
 * The demo billers' own desk. It sells a signed bill for 0.002 tUSD8 over x402: ask, get 402,
 * sign an EIP-3009 payment, get the bill.
 */
import { addresses, billers, demoBills, naira, type DemoBill } from "@earnmark/shared";
import { CHAIN_ID, billTypes, categoryId, earmarkDomain, tokenDomain, transferTypes, type Bill } from "@earnmark/shared/protocol";
import { Hono } from "hono";
import { getAddress, isAddress, keccak256, parseSignature, stringToHex, verifyTypedData, type Address, type Hex } from "viem";
import { account, pub, send, tokenAbi, type Role } from "./chain";

export const BILL_FEE = 2_000n;
const NETWORK = `aevum-${CHAIN_ID}`;

const keyOf: Record<keyof typeof billers, Role> = { stlukes: "BILLER_STLUKES", holychild: "BILLER_HOLYCHILD" };

/** A bill pays once per run id, so rehearsals can reuse the same references. */
export const billId = (ref: string, payer: Address): Hex =>
  keccak256(stringToHex(`${process.env.DEMO_RUN || "1"}:${ref}:${getAddress(payer)}`));

export async function signBill(demo: DemoBill, payer: Address): Promise<{ bill: Bill; signature: Hex }> {
  const biller = account(keyOf[demo.biller]);
  const bill: Bill = {
    billId: billId(demo.ref, payer),
    biller: biller.address,
    billerAgentId: BigInt(billers[demo.biller].agentId),
    payer: getAddress(payer),
    category: categoryId(demo.category),
    amount: BigInt(demo.units),
    refHash: keccak256(stringToHex(`${demo.ref} ${naira(demo.units)}`)),
    expiry: BigInt(Math.floor(Date.now() / 1000) + 7 * 86_400),
  };
  const signature = await biller.signTypedData({ domain: earmarkDomain, types: billTypes, primaryType: "Bill", message: bill });
  return { bill, signature };
}

export interface Payment {
  signature: Hex;
  authorization: { from: Address; to: Address; value: string; validAfter: string; validBefore: string; nonce: Hex };
}

const settled = new Map<string, Promise<Hex>>();

/** Facilitator: check the signed payment, then put it on chain. Throws a short reason when it is not acceptable. */
export async function settle({ signature, authorization: a }: Payment, payTo: Address): Promise<Hex> {
  const message = {
    from: getAddress(a.from),
    to: getAddress(a.to),
    value: BigInt(a.value),
    validAfter: BigInt(a.validAfter),
    validBefore: BigInt(a.validBefore),
    nonce: a.nonce,
  };
  const now = BigInt(Math.floor(Date.now() / 1000));
  if (message.to !== getAddress(payTo)) throw new Error("wrong payee");
  if (message.value !== BILL_FEE) throw new Error("wrong amount");
  if (message.validBefore <= now || message.validAfter > now) throw new Error("payment expired");
  const valid = await verifyTypedData({
    address: message.from,
    domain: tokenDomain,
    types: transferTypes,
    primaryType: "TransferWithAuthorization",
    message,
    signature,
  });
  if (!valid) throw new Error("bad signature");

  const key = `${message.from}:${message.nonce}`;
  const known = settled.get(key);
  if (known) return known;

  const result = (async () => {
    const used = await pub.readContract({
      address: addresses.tusd8,
      abi: tokenAbi,
      functionName: "authorizationState",
      args: [message.from, message.nonce],
    });
    if (used) throw new Error("payment already used");
    const { r, s, v } = parseSignature(signature);
    const { hash, ok } = await send(account("RELAYER"), {
      address: addresses.tusd8,
      abi: tokenAbi,
      functionName: "transferWithAuthorization",
      args: [message.from, message.to, message.value, message.validAfter, message.validBefore, message.nonce, Number(v), r, s],
    });
    if (!ok) throw new Error("settlement failed");
    return hash;
  })();
  settled.set(key, result);
  result.catch(() => settled.delete(key));
  return result;
}

export const billerRoutes = new Hono().get("/:id/bill/:ref", async (c) => {
  const { id, ref } = c.req.param();
  const payer = c.req.query("payer") ?? "";
  const demo = demoBills.find((b) => b.biller === id && b.ref === ref.toUpperCase());
  if (!demo) return c.json({ error: "no such bill" }, 404);
  if (!isAddress(payer)) return c.json({ error: "payer address required" }, 400);

  const payTo = account(keyOf[demo.biller]).address;
  const accepts = [
    {
      scheme: "exact",
      network: NETWORK,
      maxAmountRequired: BILL_FEE.toString(),
      asset: addresses.tusd8,
      payTo,
      resource: c.req.path,
      description: `Signed bill ${demo.ref}`,
      extra: { name: tokenDomain.name, version: tokenDomain.version },
    },
  ];

  const header = c.req.header("X-PAYMENT");
  if (!header) return c.json({ x402Version: 1, accepts }, 402);

  let feeTx: Hex;
  let from: Address;
  try {
    const payment = JSON.parse(Buffer.from(header, "base64").toString("utf8")).payload as Payment;
    from = payment.authorization.from;
    feeTx = await settle(payment, payTo);
  } catch (e) {
    return c.json({ x402Version: 1, error: (e as Error).message.slice(0, 120), accepts }, 402);
  }

  c.header(
    "X-PAYMENT-RESPONSE",
    Buffer.from(JSON.stringify({ success: true, transaction: feeTx, network: NETWORK, payer: from })).toString("base64"),
  );
  const { bill, signature } = await signBill(demo, payer);
  return c.json({
    ref: demo.ref,
    biller: demo.biller,
    signature,
    bill: { ...bill, billerAgentId: bill.billerAgentId.toString(), amount: bill.amount.toString(), expiry: bill.expiry.toString() },
  });
});
