/** Aevum clients, our testnet keys, and one safe way to send a transaction. */
import { aevumTestnet } from "@aevum-kit/aevum";
import { addresses } from "@earnmark/shared";
import { earmarkAbi } from "@earnmark/shared/protocol";
import {
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  createWalletClient,
  http,
  parseAbi,
  type Abi,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";

const transport = http(process.env.AEVUM_RPC || undefined, { retryCount: 3, retryDelay: 500 });
export const pub = createPublicClient({ chain: aevumTestnet, transport, batch: { multicall: true } });

export const tokenAbi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 value) returns (bool)",
  "function authorizationState(address,bytes32) view returns (bool)",
  "function transferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce,uint8 v,bytes32 r,bytes32 s)",
]);

export type Role = "AGENT" | "RELAYER" | "BILLER_STLUKES" | "BILLER_HOLYCHILD" | "SENDER";

export function account(role: Role): PrivateKeyAccount {
  const key = process.env[`${role}_KEY`]?.trim();
  if (!key) throw new Error(`${role}_KEY is not set`);
  return privateKeyToAccount(key as Hex);
}

/** The demo account (Ngozi). Visitors open their own; see accounts.ts. */
export const SENDER = (process.env.SENDER_ADDRESS || "0x579c34Ed97F8e94db8798128413d6d6aadDd397a") as Address;

export interface Call {
  address: Address;
  abi: Abi;
  functionName: string;
  args: readonly unknown[];
}

export const earmark = (functionName: string, args: readonly unknown[]): Call => ({
  address: addresses.earmark,
  abi: earmarkAbi as Abi,
  functionName,
  args,
});

/** The custom error name a call would revert with, or null when it would succeed. */
export async function refusalOf(from: Address, call: Call, blockNumber?: bigint): Promise<string | null> {
  try {
    await pub.simulateContract({ account: from, blockNumber, ...call });
    return null;
  } catch (e) {
    const reverted = e instanceof BaseError ? e.walk((x) => x instanceof ContractFunctionRevertedError) : null;
    if (reverted instanceof ContractFunctionRevertedError) {
      return reverted.data?.errorName ?? reverted.reason ?? "Reverted";
    }
    throw e; // A network failure is not a refusal.
  }
}

// One transaction at a time per key, so two requests never pick the same nonce.
const queues = new Map<Address, Promise<unknown>>();

export async function sendValue(from: PrivateKeyAccount, to: Address, value: bigint): Promise<void> {
  const wallet = createWalletClient({ account: from, chain: aevumTestnet, transport });
  const hash = await wallet.sendTransaction({ to, value, type: "legacy" });
  await pub.waitForTransactionReceipt({ hash });
}

export function send(from: PrivateKeyAccount, call: Call, gas?: bigint): Promise<{ hash: Hex; ok: boolean }> {
  const run = async () => {
    const wallet = createWalletClient({ account: from, chain: aevumTestnet, transport });
    const hash = await wallet.writeContract({ ...call, type: "legacy", gas });
    // Failure drill: the transaction is broadcast, then the RPC "times out" before the receipt arrives.
    if (process.env.FORCE_RPC_FAIL === "1") {
      process.env.FORCE_RPC_FAIL = "used";
      throw new Error(`RPC timeout (forced) after broadcasting ${hash}`);
    }
    const receipt = await pub.waitForTransactionReceipt({ hash });
    return { hash, ok: receipt.status === "success" };
  };
  const next = (queues.get(from.address) ?? Promise.resolve()).then(run, run);
  queues.set(from.address, next);
  return next;
}
