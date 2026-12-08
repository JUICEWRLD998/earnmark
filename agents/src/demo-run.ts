/**
 * The whole journey on Aevum testnet, through the service's own routes, then the money goes back.
 * `pnpm demo:run`. Needs SENDER_KEY as well as the service keys.
 */
import { PER_BILL_CAP, addresses, demoBills, startingPots, txUrl, type Category } from "@earnmark/shared";
import {
  categoriesHash,
  categoryId,
  earmarkAbi,
  earmarkDomain,
  grantTypes,
  receiveTypes,
  revokeTypes,
  tokenDomain,
  transferTypes,
  withdrawTypes,
} from "@earnmark/shared/protocol";
import { keccak256, parseSignature, toHex, type Address, type Hex } from "viem";
import { generatePrivateKey } from "viem/accounts";

process.env.DEMO_RUN = `run-${Date.now()}`;

const { app } = await import("./app");
const { buyBill, payAddress, payBill } = await import("./agent");
const { account, pub, send, tokenAbi } = await import("./chain");
const { signBill } = await import("./biller");
const { readState } = await import("./state");

const sender = account("SENDER");
const agent = account("AGENT");
const cats = Object.keys(startingPots) as Category[];
let nonce = BigInt(Date.now());

const balance = (who: Address) =>
  pub.readContract({ address: addresses.tusd8, abi: tokenAbi, functionName: "balanceOf", args: [who] });

const pot = (c: Category) =>
  pub.readContract({ address: addresses.earmark, abi: earmarkAbi, functionName: "pots", args: [sender.address, categoryId(c)] });

const show = (step: string, hash?: Hex) => console.log(step.padEnd(46), hash ? txUrl(hash) : "ok");

async function relayed(action: string, body: object): Promise<Hex> {
  const res = await app.request(`/relay/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body, (_, v) => (typeof v === "bigint" ? v.toString() : v)),
  });
  const out = (await res.json()) as any;
  if (!out.ok) throw new Error(`${action} refused: ${out.error}`);
  return out.hash;
}

/** Gasless token move between our own wallets. */
async function move(from: ReturnType<typeof account>, to: Address, value: bigint) {
  const validBefore = BigInt(Math.floor(Date.now() / 1000) + 600);
  const message = { from: from.address, to, value, validAfter: 0n, validBefore, nonce: keccak256(generatePrivateKey()) };
  const sig = parseSignature(
    await from.signTypedData({ domain: tokenDomain, types: transferTypes, primaryType: "TransferWithAuthorization", message }),
  );
  const { hash, ok } = await send(account("RELAYER"), {
    address: addresses.tusd8,
    abi: tokenAbi,
    functionName: "transferWithAuthorization",
    args: [from.address, to, value, 0n, validBefore, message.nonce, Number(sig.v), sig.r, sig.s],
  });
  if (!ok) throw new Error("token move failed");
  return hash;
}

async function emptyPots() {
  for (const c of cats) {
    const amount = await pot(c);
    if (amount === 0n) continue;
    const message = { sender: sender.address, category: categoryId(c), amount, nonce: nonce++ };
    const sig = await sender.signTypedData({ domain: earmarkDomain, types: withdrawTypes, primaryType: "Withdraw", message });
    show(`recycle: withdraw ${c}`, await relayed("withdraw", { ...message, sig }));
  }
}

// ---------------------------------------------------------------------------- preflight
await emptyPots();
const total = BigInt(cats.reduce((sum, c) => sum + startingPots[c], 0));
if ((await balance(agent.address)) < 4_000n) show("setup: agent fee float", await move(sender, agent.address, 20_000n));
const have = await balance(sender.address);
if (have < total) throw new Error(`sender holds ${have} tUSD8 units, needs ${total}`);

// ---------------------------------------------------------------------------- 1. deposit
const now = BigInt(Math.floor(Date.now() / 1000));
const deposit = {
  from: sender.address,
  categories: cats.map(categoryId),
  amounts: cats.map((c) => BigInt(startingPots[c])),
  salt: toHex(nonce++, { size: 32 }),
  validAfter: 0n,
  validBefore: now + 3600n,
};
const depositNonce = await pub.readContract({ address: addresses.earmark, abi: earmarkAbi, functionName: "depositNonce", args: [deposit] });
const depositSig = await sender.signTypedData({
  domain: tokenDomain,
  types: receiveTypes,
  primaryType: "ReceiveWithAuthorization",
  message: { from: sender.address, to: addresses.earmark, value: total, validAfter: 0n, validBefore: deposit.validBefore, nonce: depositNonce },
});
show("1 deposit (sender signs, relayer pays gas)", await relayed("deposit", { deposit, sig: depositSig }));

// ---------------------------------------------------------------------------- 2. mandate
const categories = [categoryId("HEALTH"), categoryId("SCHOOL")];
const grant = { sender: sender.address, agent: agent.address, perBillCap: BigInt(PER_BILL_CAP), expiry: now + 30n * 86_400n, nonce: nonce++ };
const grantSig = await sender.signTypedData({
  domain: earmarkDomain,
  types: grantTypes,
  primaryType: "GrantMandate",
  message: { ...grant, categoriesHash: categoriesHash(categories) },
});
show("2 grant the family agent", await relayed("grant", { ...grant, categories, sig: grantSig }));

// ---------------------------------------------------------------------------- 3-5. buy bill, pay, rate
const bill = await buyBill(demoBills[0]);
show("3 x402: agent buys the signed bill", bill.feeTx);
const paid = await payBill(bill.bill, bill.signature);
if (paid.kind !== "paid") throw new Error(`payment not made: ${JSON.stringify(paid)}`);
show("4 payBill to the hospital", paid.hash);
if (!paid.feedbackTx) throw new Error("reputation feedback missing");
show("5 ERC-8004 reputation feedback", paid.feedbackTx);

const stranger = await payAddress("0x8f3a000000000000000000000000000000000001");
if (stranger.kind !== "refused" || stranger.reason !== "NotAVerifiedBiller") throw new Error(`stranger: ${JSON.stringify(stranger)}`);
show("  stranger refused: NotAVerifiedBiller", stranger.hash);

const seen = await readState(sender.address);
if (!seen.receipts.some((r) => r.hash === paid.hash)) throw new Error("receipt not in /state");
show("  receipt is readable from /state");

// ---------------------------------------------------------------------------- 6. revoke
const revoke = { sender: sender.address, agent: agent.address, nonce: nonce++ };
const revokeSig = await sender.signTypedData({ domain: earmarkDomain, types: revokeTypes, primaryType: "RevokeMandate", message: revoke });
show("6 revoke", await relayed("revoke", { ...revoke, sig: revokeSig }));
const next = await signBill({ ...demoBills[0], ref: "SL-AFTER" }, sender.address);
const after = await payBill(next.bill, next.signature);
if (after.kind !== "refused" || after.reason !== "MandateRevokedError") throw new Error(`after revoke: ${JSON.stringify(after)}`);
show("  next payment refused: MandateRevokedError", after.hash);

// ---------------------------------------------------------------------------- recycle
await emptyPots();
show("recycle: hospital returns what it received", await move(account("BILLER_STLUKES"), sender.address, bill.bill.amount + 2_000n));
console.log("sender tUSD8 units now:", (await balance(sender.address)).toString());
