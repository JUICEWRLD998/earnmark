/** What the sender's app shows. Everything is read from the chain; nothing is stored here. */
import { MAX_LOG_RANGE } from "@aevum-kit/aevum";
import { PER_BILL_CAP, addresses, demoBills, type Category } from "@earnmark/shared";
import { categoryId, earmarkAbi } from "@earnmark/shared/protocol";
import { getAbiItem, hexToString, parseEventLogs, type AbiEvent, type Address, type Hex } from "viem";
import { agentFor } from "./accounts";
import { billId } from "./biller";
import { pub, tokenAbi } from "./chain";
import { readRefusals } from "./refusals";

const DEPLOY_TX = "0x170fd2643cba2fa8586515923aff35deca2457fa8db335d45b816a3e737e0033";
const CATEGORIES: Category[] = ["SCHOOL", "HEALTH", "CASH"];

const events = ["Deposited", "BillPaid", "Withdrawn", "ApprovalRequested", "BillRejected"].map(
  (name) => getAbiItem({ abi: earmarkAbi, name: name as "BillPaid" }) as AbiEvent,
);

let scanned: bigint | undefined;
const history: any[] = [];
let syncing: Promise<void> | undefined;

/**
 * A fresh instance takes everything older than the last 1,000 blocks from the explorer in one request,
 * so a cold start stays fast however old the contract gets. Falls back to scanning from deployment.
 */
async function backfill(head: bigint): Promise<bigint> {
  try {
    const cut = head - MAX_LOG_RANGE;
    const url = `https://explorer-test.qday.info/api?module=logs&action=getLogs&address=${addresses.earmark}&fromBlock=0&toBlock=latest`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const raw = ((await res.json()) as { result: any[] }).result;
    // The explorer returns at most 1,000 logs. At that size the list may be cut, so scan instead.
    if (raw.length >= 1000) throw new Error("too many logs");
    const logs = raw
      .map((l) => ({
        ...l,
        topics: l.topics.filter(Boolean),
        blockNumber: BigInt(l.blockNumber),
        logIndex: Number(l.logIndex === "0x" ? 0 : l.logIndex),
      }))
      .filter((l) => l.blockNumber <= cut);
    history.push(...parseEventLogs({ abi: events, logs }));
    history.sort((a, b) => Number(a.blockNumber - b.blockNumber) || a.logIndex - b.logIndex);
    return cut;
  } catch {
    return (await pub.getTransactionReceipt({ hash: DEPLOY_TX })).blockNumber - 1n;
  }
}

async function sync() {
  const head = await pub.getBlockNumber();
  scanned ??= await backfill(head);
  if (head <= scanned) return;
  // One request per 1,000-block window (Aevum's limit) for all five events, a few windows at a time.
  const starts: bigint[] = [];
  for (let from = scanned + 1n; from <= head; from += MAX_LOG_RANGE) starts.push(from);
  const fresh: any[] = [];
  for (let i = 0; i < starts.length; i += 15) {
    const windows = starts.slice(i, i + 15).map((fromBlock) => {
      const end = fromBlock + MAX_LOG_RANGE - 1n;
      return pub.getLogs({ address: addresses.earmark, events, fromBlock, toBlock: end < head ? end : head });
    });
    fresh.push(...(await Promise.all(windows)).flat());
  }
  fresh.sort((a, b) => Number(a.blockNumber - b.blockNumber) || a.logIndex - b.logIndex);
  history.push(...fresh);
  scanned = head;
}

const read = <T>(functionName: string, args: readonly unknown[]) =>
  pub.readContract({ address: addresses.earmark, abi: earmarkAbi, functionName, args } as any) as Promise<T>;

export async function readState(sender: Address) {
  syncing ??= sync().finally(() => (syncing = undefined));
  await syncing;
  const agent = agentFor(sender).address;
  const refused = readRefusals(sender, agent);

  const [amounts, mandate, allowed, wallet] = await Promise.all([
    Promise.all(CATEGORIES.map((c) => read<bigint>("pots", [sender, categoryId(c)]))),
    read<readonly [bigint, bigint, boolean, boolean, number]>("mandates", [sender, agent]),
    Promise.all(CATEGORIES.map((c) => read<boolean>("categoryAllowed", [sender, agent, categoryId(c)]))),
    pub.readContract({ address: addresses.tusd8, abi: tokenAbi, functionName: "balanceOf", args: [sender] }),
  ]);
  const [perBillCap, expiry, exists, revoked] = mandate;

  const refs = new Map(demoBills.map((b) => [billId(b.ref, sender), b.ref]));
  const running: Record<string, bigint> = {};
  const receipts: any[] = [];
  const pending = new Map<Hex, object>();
  const mine = sender.toLowerCase();

  for (const log of history) {
    const a = log.args;
    if (String(a.sender ?? a.payer).toLowerCase() !== mine) continue;
    const category = a.category ? hexToString(a.category, { size: 32 }) : "";
    if (log.eventName === "Deposited") {
      a.categories.forEach((c: Hex, i: number) => {
        const name = hexToString(c, { size: 32 });
        running[name] = (running[name] ?? 0n) + a.amounts[i];
      });
    } else if (log.eventName === "Withdrawn") {
      running[category] = (running[category] ?? 0n) - a.amount;
    } else if (log.eventName === "ApprovalRequested") {
      pending.set(a.billId, { billId: a.billId, ref: refs.get(a.billId), biller: a.biller, category, units: Number(a.amount), hash: log.transactionHash });
    } else if (log.eventName === "BillRejected") {
      pending.delete(a.billId);
    } else {
      pending.delete(a.billId);
      const before = running[category] ?? 0n;
      running[category] = before - a.amount;
      receipts.unshift({
        billId: a.billId,
        ref: refs.get(a.billId),
        biller: a.biller,
        category,
        units: Number(a.amount),
        before: Number(before),
        after: Number(before - a.amount),
        hash: log.transactionHash,
        billerSignature: a.billerSignature,
      });
    }
  }

  return {
    sender,
    agent,
    block: Number(scanned),
    walletUnits: Number(wallet),
    pots: Object.fromEntries(CATEGORIES.map((c, i) => [c, Number(amounts[i])])),
    mandate: {
      status: !exists ? "none" : revoked ? "revoked" : Number(expiry) < Date.now() / 1000 ? "expired" : "active",
      perBillCap: exists ? Number(perBillCap) : PER_BILL_CAP,
      expiry: Number(expiry),
      categories: CATEGORIES.filter((_, i) => allowed[i]),
    },
    receipts: receipts.slice(0, 20),
    pending: [...pending.values()],
    refusals: await refused,
  };
}
