/**
 * Anyone can open an account. Each one gets its own agent key, derived from the service's agent key and the
 * sender's address, so no database is needed and one family's agent can never act for another.
 */
import { createHmac } from "node:crypto";
import { concat, getAddress, keccak256, parseEther, verifyMessage, type Address, type Hex } from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { SENDER, account, pub, sendValue } from "./chain";

export const isDemoSender = (sender: Address) => sender.toLowerCase() === SENDER.toLowerCase();

export function agentFor(sender: Address): PrivateKeyAccount {
  if (isDemoSender(sender)) return account("AGENT");
  return privateKeyToAccount(keccak256(concat([process.env.AGENT_KEY!.trim() as Hex, getAddress(sender)])));
}

/** A personal agent pays its own gas, so top it up when it runs low. */
export async function ensureGas(agent: Address) {
  if ((await pub.getBalance({ address: agent })) >= parseEther("0.003")) return;
  await sendValue(account("RELAYER"), agent, parseEther("0.01"));
}

const mac = (hex: string) => createHmac("sha256", process.env.AGENT_KEY!.trim()).update(`link:${hex}`).digest("hex").slice(0, 20);

/** 60 characters, so it fits a Telegram start link. Only this service can make one. */
export const linkCode = (sender: Address) => {
  const hex = sender.slice(2).toLowerCase();
  return `${hex}${mac(hex)}`;
};

export function senderFromCode(code: string): Address | null {
  const match = code.match(/^([0-9a-f]{40})([0-9a-f]{20})$/);
  if (!match || mac(match[1]) !== match[2]) return null;
  return getAddress(`0x${match[1]}`);
}

/** The browser proves it holds the sender's key before the service does anything in that account's name. */
export const signedBy = (sender: Address, message: string, signature: Hex) =>
  verifyMessage({ address: sender, message, signature }).catch(() => false);

const hits = new Map<string, number[]>();
/** Per-instance limit, so one visitor cannot spend our testnet gas without end. */
export function allow(key: string, perHour: number): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => Date.now() - t < 3_600_000);
  if (recent.length >= perHour) return false;
  hits.set(key, [...recent, Date.now()]);
  return true;
}
