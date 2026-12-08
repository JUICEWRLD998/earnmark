/**
 * Test-money housekeeping for scripted runs (eval). Everything is signed by our own testnet keys and sent through
 * the same relayer the web app uses. Money only moves between our own wallets and the Earmark contract.
 */
import { PER_BILL_CAP, addresses, startingPots, type Category } from "@earnmark/shared";
import {
  categoriesHash,
  categoryId,
  earmarkAbi,
  earmarkDomain,
  grantTypes,
  receiveTypes,
  tokenDomain,
  transferTypes,
  withdrawTypes,
} from "@earnmark/shared/protocol";
import { keccak256, parseSignature, toHex, type Address, type Hex } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { account, pub, send, tokenAbi, type Role } from "./chain";
import { relay } from "./relayer";

const sender = account("SENDER");
const cats = Object.keys(startingPots) as Category[];
let nonce = BigInt(Date.now()) * 1000n;

export const balance = (who: Address) =>
  pub.readContract({ address: addresses.tusd8, abi: tokenAbi, functionName: "balanceOf", args: [who] });

const pot = (c: Category) =>
  pub.readContract({ address: addresses.earmark, abi: earmarkAbi, functionName: "pots", args: [sender.address, categoryId(c)] });

async function relayed(action: string, body: object): Promise<Hex> {
  const out = await relay(action as never, body as never);
  if (!out.ok) throw new Error(`${action} refused: ${out.error}`);
  return out.hash;
}

/** Gasless token move between our own wallets. */
async function move(from: Role, to: Address, value: bigint): Promise<Hex> {
  const who = account(from);
  const validBefore = BigInt(Math.floor(Date.now() / 1000) + 600);
  const message = { from: who.address, to, value, validAfter: 0n, validBefore, nonce: keccak256(generatePrivateKey()) };
  const sig = parseSignature(
    await who.signTypedData({ domain: tokenDomain, types: transferTypes, primaryType: "TransferWithAuthorization", message }),
  );
  const { hash, ok } = await send(account("RELAYER"), {
    address: addresses.tusd8,
    abi: tokenAbi,
    functionName: "transferWithAuthorization",
    args: [who.address, to, value, 0n, validBefore, message.nonce, Number(sig.v), sig.r, sig.s],
  });
  if (!ok) throw new Error(`move from ${from} reverted`);
  return hash;
}

/** Billers hand back what the run paid them; the pots go back to the sender's wallet. */
export async function recycle() {
  for (const role of ["BILLER_STLUKES", "BILLER_HOLYCHILD"] as const) {
    const held = await balance(account(role).address);
    if (held > 0n) await move(role, sender.address, held);
  }
  for (const c of cats) {
    const amount = await pot(c);
    if (amount === 0n) continue;
    const message = { sender: sender.address, category: categoryId(c), amount, nonce: nonce++ };
    const sig = await sender.signTypedData({ domain: earmarkDomain, types: withdrawTypes, primaryType: "Withdraw", message });
    await relayed("withdraw", { ...message, sig });
  }
}

/** Fill the three pots to the demo amounts and allow the family agent on School and Health. */
export async function fillAndAllow() {
  const agent = account("AGENT");
  if ((await balance(agent.address)) < 20_000n) await move("SENDER", agent.address, 40_000n);
  const total = BigInt(cats.reduce((sum, c) => sum + startingPots[c], 0));
  const have = await balance(sender.address);
  if (have < total) throw new Error(`sender holds ${have} tUSD8 units, needs ${total}`);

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
  await relayed("deposit", { deposit, sig: depositSig });

  const categories = [categoryId("HEALTH"), categoryId("SCHOOL")];
  const grant = { sender: sender.address, agent: agent.address, perBillCap: BigInt(PER_BILL_CAP), expiry: now + 30n * 86_400n, nonce: nonce++ };
  const sig = await sender.signTypedData({
    domain: earmarkDomain,
    types: grantTypes,
    primaryType: "GrantMandate",
    message: { ...grant, categoriesHash: categoriesHash(categories) },
  });
  await relayed("grant", { ...grant, categories, sig });
}
