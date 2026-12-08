/**
 * A brand-new visitor, end to end on Aevum testnet: new key, starter money, own pots and limits, own agent,
 * a bill the biller issues on the spot, a scam attempt. `pnpm --filter agents account:run`.
 * Set AGENTS_URL to run it against the hosted service. Unused test money goes back to the relayer.
 */
import { addresses, txUrl } from "@earnmark/shared";
import { categoriesHash, categoryId, earmarkAbi, earmarkDomain, grantTypes, receiveTypes, tokenDomain, transferTypes, withdrawTypes } from "@earnmark/shared/protocol";
import { keccak256, parseSignature, toHex, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { app } from "./app";
import { account, pub, send, tokenAbi } from "./chain";

const me = privateKeyToAccount(generatePrivateKey());
const hosted = process.env.AGENTS_URL;
const request = async (path: string, init?: RequestInit) => (hosted ? fetch(new URL(path, hosted), init) : app.request(path, init));

async function post(path: string, body: object): Promise<any> {
  const res = await request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body, (_, v) => (typeof v === "bigint" ? v.toString() : v)),
  });
  const out = (await res.json()) as any;
  if (!out.ok) throw new Error(`${path}: ${out.error}`);
  return out;
}
const state = async () => (await (await request(`/state?sender=${me.address}`)).json()) as any;
const show = (step: string, hash?: Hex) => console.log(step.padEnd(52), hash ? txUrl(hash) : "ok");
const now = BigInt(Math.floor(Date.now() / 1000));
let nonce = BigInt(Date.now());

console.log("new visitor", me.address);
show("1 starter money", (await post("/start", { address: me.address })).hash);

const cats = ["SCHOOL", "HEALTH"] as const;
const amounts = [12_500n, 8_333n]; // ₦1,500 and ₦1,000, chosen by the visitor
const deposit = { from: me.address, categories: cats.map(categoryId), amounts, salt: toHex(nonce++, { size: 32 }), validAfter: 0n, validBefore: now + 3600n };
const depositNonce = await pub.readContract({ address: addresses.earmark, abi: earmarkAbi, functionName: "depositNonce", args: [deposit] });
const depositSig = await me.signTypedData({
  domain: tokenDomain,
  types: receiveTypes,
  primaryType: "ReceiveWithAuthorization",
  message: { from: me.address, to: addresses.earmark, value: 20_833n, validAfter: 0n, validBefore: deposit.validBefore, nonce: depositNonce },
});
show("2 fund own pots", (await post("/relay/deposit", { deposit, sig: depositSig })).hash);

const { agent } = await state();
const categories = [categoryId("HEALTH")]; // this visitor allows Health only
const grant = { sender: me.address, agent, perBillCap: 10_000n, expiry: now + 86_400n, nonce: nonce++ };
const grantSig = await me.signTypedData({ domain: earmarkDomain, types: grantTypes, primaryType: "GrantMandate", message: { ...grant, categoriesHash: categoriesHash(categories) } });
show("3 allow own agent (Health, ₦1,200 a bill)", (await post("/relay/grant", { ...grant, categories, sig: grantSig })).hash);

const issued = await post("/issue", { biller: "stlukes", amount: 600 });
console.log("4 hospital issues a bill".padEnd(52), issued.bill.ref, issued.amount);

const ask = async (target: string) =>
  (await post("/pay", { sender: me.address, target, signature: await me.signMessage({ message: `Earnmark: ask my agent to pay ${target} (${me.address})` }) })).outcome;

const paid = await ask(issued.bill.ref);
if (paid.kind !== "paid") throw new Error(`expected paid, got ${JSON.stringify(paid)}`);
show("5 own agent pays it", paid.hash);

const scam = await ask("0x8f3a000000000000000000000000000000000001");
if (scam.kind !== "refused" || scam.reason !== "NotAVerifiedBiller") throw new Error(`scam: ${JSON.stringify(scam)}`);
show("6 scam address refused", scam.hash);

const school = await post("/issue", { biller: "holychild", amount: 500 });
const asked = await ask(school.bill.ref);
if (asked.kind !== "pending") throw new Error(`expected approval request, got ${JSON.stringify(asked)}`);
show("7 school bill (not allowed) goes to approval", asked.hash);

const tampered = issued.bill.ref.replace("-600-", "-900-");
const edited = await ask(tampered).then(
  () => "ACCEPTED",
  (e: Error) => e.message,
);
console.log("8 edited reference".padEnd(52), edited);
if (!edited.includes("UnknownBill")) throw new Error("tampered reference was accepted");

for (const c of cats) {
  const s = await state();
  if (!s.pots[c]) continue;
  const message = { sender: me.address, category: categoryId(c), amount: BigInt(s.pots[c]), nonce: nonce++ };
  const sig = await me.signTypedData({ domain: earmarkDomain, types: withdrawTypes, primaryType: "Withdraw", message });
  show(`9 withdraw ${c}`, (await post("/relay/withdraw", { ...message, sig })).hash);
}
const end = await state();
console.log("receipts", end.receipts.length, "pending", end.pending.length, "refusals", end.refusals.length, "wallet", end.walletUnits);
const left = BigInt(end.walletUnits);
if (left > 0n) {
  const relayer = account("RELAYER");
  const message = { from: me.address, to: relayer.address, value: left, validAfter: 0n, validBefore: now + 3600n, nonce: keccak256(generatePrivateKey()) };
  const s = parseSignature(await me.signTypedData({ domain: tokenDomain, types: transferTypes, primaryType: "TransferWithAuthorization", message }));
  const back = await send(relayer, {
    address: addresses.tusd8,
    abi: tokenAbi,
    functionName: "transferWithAuthorization",
    args: [me.address, relayer.address, left, 0n, message.validBefore, message.nonce, Number(s.v), s.r, s.s],
  });
  show("10 unused test money back to the relayer", back.hash);
}
process.exit(0);
