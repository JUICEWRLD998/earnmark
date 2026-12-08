/**
 * Refused payments, read back from the chain. A refused transaction emits no event, so we list the agent's
 * transactions on the explorer, keep the failed `payBill` calls, and ask the contract why each one failed.
 * Nothing is stored, so a restarted or second service instance shows the same list.
 */
import { addresses } from "@earnmark/shared";
import { earmarkAbi } from "@earnmark/shared/protocol";
import { decodeFunctionData, type Address, type Hex } from "viem";
import { refusals as recent } from "./agent";
import { earmark, refusalOf } from "./chain";

const EXPLORER_API = "https://explorer-test.qday.info/api";

export type Refusal = { address: Address; reason: string; hash: Hex; at: number };

const reasons = new Map<Hex, string>();

// The web app asks every few seconds; the explorer does not need to be asked that often.
const lists = new Map<string, { at: number; list: Promise<Refusal[]> }>();

export async function readRefusals(sender: Address, agent: Address): Promise<Refusal[]> {
  const key = `${sender}:${agent}`;
  let cached = lists.get(key);
  if (!cached || Date.now() - cached.at > 6_000) {
    cached = { at: Date.now(), list: fromExplorer(sender, agent) };
    lists.set(key, cached);
  }
  const found = await cached.list;
  // The explorer indexes a few seconds late, so add this instance's newest refusals.
  const seen = new Set(found.map((r) => r.hash));
  const mine = recent.filter((r) => r.sender === sender && !seen.has(r.hash));
  return [...mine, ...found].sort((a, b) => b.at - a.at).slice(0, 10);
}

async function fromExplorer(sender: Address, agent: Address): Promise<Refusal[]> {
  let found: Refusal[] = [];
  try {
    const failedBills: { tx: any; args: readonly unknown[]; biller: Address }[] = [];
    const url = `${EXPLORER_API}?module=account&action=txlist&address=${agent}&sort=desc&page=1&offset=60`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const txs = ((await res.json()) as { result: any[] }).result;
    for (const tx of txs) {
      if (failedBills.length === 10) break;
      const failed = tx.txreceipt_status === "0" || tx.isError === "1";
      if (!failed || tx.to?.toLowerCase() !== addresses.earmark.toLowerCase()) continue;
      const call = decodeFunctionData({ abi: earmarkAbi, data: tx.input });
      if (call.functionName !== "payBill") continue;
      const bill = (call.args as any)[0] as { biller: Address; payer: Address };
      if (bill.payer.toLowerCase() !== sender.toLowerCase()) continue;
      failedBills.push({ tx, args: call.args!, biller: bill.biller });
    }
    found = await Promise.all(
      failedBills.map(async ({ tx, args, biller }) => {
        let reason = reasons.get(tx.hash);
        if (!reason) {
          const before = BigInt(tx.blockNumber) - 1n;
          const answer = await refusalOf(agent, earmark("payBill", args), before).catch(() => null);
          // Cache only a real answer: after a network failure, ask again next time.
          if (answer) reasons.set(tx.hash, answer);
          reason = answer ?? "Reverted";
        }
        return { address: biller, reason, hash: tx.hash as Hex, at: Number(tx.timeStamp) * 1000 };
      }),
    );
  } catch {
    // Explorer down: fall back to what this instance has seen itself.
  }
  return found;
}
