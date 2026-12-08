"use client";

/**
 * The sender's side. State comes from the chain through the service; actions are signed in the browser
 * by the demo wallet and submitted by the relayer, so the sender never needs a gas token.
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { PER_BILL_CAP, addresses, refusalText, startingPots, txUrl, type Category } from "@earnmark/shared";
import {
  approveTypes,
  categoriesHash,
  categoryId,
  earmarkDomain,
  grantTypes,
  receiveTypes,
  rejectTypes,
  revokeTypes,
  tokenDomain,
} from "@earnmark/shared/protocol";
import { encodeAbiParameters, keccak256, toHex, type Address, type Hex } from "viem";
import { toast } from "sonner";
import { KeyRound, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";

const SERVICE = process.env.NEXT_PUBLIC_AGENTS_URL || "http://localhost:8787";
const KEY = "earnmark:demo-wallet";

export interface ChainState {
  sender: Address;
  agent: Address;
  walletUnits: number;
  pots: Record<Category, number>;
  mandate: { status: "none" | "active" | "revoked" | "expired"; perBillCap: number; expiry: number; categories: Category[] };
  receipts: { billId: Hex; ref?: string; biller: Address; category: Category; units: number; before: number; after: number; hash: Hex; billerSignature: Hex }[];
  pending: { billId: Hex; ref?: string; biller: Address; category: Category; units: number; hash: Hex }[];
  refusals: { address: Address; reason: string; hash: Hex; at: number }[];
}

interface Demo {
  state: ChainState | null;
  offline: boolean;
  /** Null until this browser holds the demo wallet; without it the pages are read-only. */
  wallet: PrivateKeyAccount | null;
  loadKey: (key: string) => boolean;
  busy: string | null;
  last: { error?: string; hash?: Hex } | null;
  fund: () => void;
  grant: () => void;
  revoke: () => void;
  approve: (billId: Hex) => void;
  reject: (billId: Hex) => void;
}

const Context = createContext<Demo | null>(null);

const DONE: Record<string, string> = {
  fund: "Pots funded",
  grant: "Emeka's agent can pay",
  revoke: "Agent switched off",
  approve: "Bill approved and paid",
  reject: "Bill rejected",
};

const nowSeconds = () => BigInt(Math.floor(Date.now() / 1000));
const newNonce = () => BigInt(Date.now());

export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ChainState | null>(null);
  const [offline, setOffline] = useState(false);
  const [wallet, setWallet] = useState<PrivateKeyAccount | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<Demo["last"]>(null);

  const loadKey = useCallback((key: string) => {
    try {
      const account = privateKeyToAccount(key.trim() as Hex);
      setWallet(account);
      localStorage.setItem(KEY, key.trim());
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    // A key in the address fragment never reaches a server. Take it, then remove it from the bar.
    const fromLink = new URLSearchParams(location.hash.slice(1)).get("key");
    if (fromLink) history.replaceState(null, "", location.pathname);
    const saved = fromLink ?? localStorage.getItem(KEY);
    if (saved) loadKey(saved);
  }, [loadKey]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`${SERVICE}/state`);
      if (!res.ok) throw new Error();
      setState(await res.json());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, [refresh]);

  const act = async (label: string, action: string, sign: (w: PrivateKeyAccount, s: ChainState) => Promise<object>) => {
    if (!wallet || !state || busy) return;
    setBusy(label);
    setLast(null);
    const id = toast.loading("Signed. Waiting for Aevum…");
    try {
      const body = await sign(wallet, state);
      const res = await fetch(`${SERVICE}/relay/${action}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body, (_, v) => (typeof v === "bigint" ? v.toString() : v)),
      });
      const out = await res.json();
      if (out.ok) {
        setLast({ hash: out.hash });
        toast.success(DONE[label] ?? "Done", {
          id,
          description: "Confirmed on Aevum testnet",
          action: { label: "View", onClick: () => window.open(txUrl(out.hash), "_blank", "noopener") },
        });
      } else {
        const error = (refusalText as Record<string, string>)[out.error] ?? `Not done (${out.error}).`;
        setLast({ error });
        toast.error("Not done", { id, description: error });
      }
      await refresh();
    } catch {
      const error = "The service did not answer. Check your receipts before trying again.";
      setLast({ error });
      toast.error("No answer", { id, description: error });
    } finally {
      setBusy(null);
    }
  };

  const decide = (action: "approve" | "reject", billId: Hex) =>
    act(action, action, async (w) => {
      const message = { sender: w.address, billId, nonce: newNonce() };
      const sig =
        action === "approve"
          ? await w.signTypedData({ domain: earmarkDomain, types: approveTypes, primaryType: "ApproveBill", message })
          : await w.signTypedData({ domain: earmarkDomain, types: rejectTypes, primaryType: "RejectBill", message });
      return { ...message, sig };
    });

  const demo: Demo = {
    state,
    offline,
    wallet,
    loadKey,
    busy,
    last,
    fund: () =>
      act("fund", "deposit", async (w) => {
        const cats = Object.keys(startingPots) as Category[];
        const categories = cats.map(categoryId);
        const amounts = cats.map((c) => BigInt(startingPots[c]));
        const salt = toHex(newNonce(), { size: 32 });
        const validBefore = nowSeconds() + 3600n;
        // Same hash as Earnmark.depositNonce, so the relayer cannot re-split the money.
        const nonce = keccak256(
          encodeAbiParameters(
            [{ type: "address" }, { type: "bytes32[]" }, { type: "uint256[]" }, { type: "bytes32" }],
            [w.address, categories, amounts, salt],
          ),
        );
        const sig = await w.signTypedData({
          domain: tokenDomain,
          types: receiveTypes,
          primaryType: "ReceiveWithAuthorization",
          message: { from: w.address, to: addresses.earmark, value: amounts.reduce((a, b) => a + b), validAfter: 0n, validBefore, nonce },
        });
        return { deposit: { from: w.address, categories, amounts, salt, validAfter: 0n, validBefore }, sig };
      }),
    grant: () =>
      act("grant", "grant", async (w, s) => {
        const categories = [categoryId("HEALTH"), categoryId("SCHOOL")];
        const message = { sender: w.address, agent: s.agent, perBillCap: BigInt(PER_BILL_CAP), expiry: nowSeconds() + 30n * 86_400n, nonce: newNonce() };
        const sig = await w.signTypedData({
          domain: earmarkDomain,
          types: grantTypes,
          primaryType: "GrantMandate",
          message: { ...message, categoriesHash: categoriesHash(categories) },
        });
        return { ...message, categories, sig };
      }),
    revoke: () =>
      act("revoke", "revoke", async (w, s) => {
        const message = { sender: w.address, agent: s.agent, nonce: newNonce() };
        const sig = await w.signTypedData({ domain: earmarkDomain, types: revokeTypes, primaryType: "RevokeMandate", message });
        return { ...message, sig };
      }),
    approve: (billId) => void decide("approve", billId),
    reject: (billId) => void decide("reject", billId),
  };

  return <Context.Provider value={demo}>{children}</Context.Provider>;
}

export function useDemo(): Demo {
  const demo = useContext(Context);
  if (!demo) throw new Error("useDemo must be used inside <DemoProvider>");
  return demo;
}

/** Service and wallet notices. Results of actions arrive as toasts. */
export function Status() {
  const { offline, wallet, loadKey } = useDemo();
  const [key, setKey] = useState("");
  const [bad, setBad] = useState(false);

  return (
    <>
      {offline && (
        <div className="flex items-center gap-3 rounded-xl border border-warning/25 bg-warning-soft px-4 py-3 text-sm" role="status">
          <WifiOff className="size-4 shrink-0 text-warning" aria-hidden="true" />
          The service is not answering. Figures may be out of date.
        </div>
      )}
      {!wallet && (
        <form
          className="flex flex-col gap-3 rounded-xl border border-dashed border-input bg-card/60 p-4 sm:flex-row sm:items-center"
          onSubmit={(e) => {
            e.preventDefault();
            setBad(!loadKey(key));
          }}
        >
          <div className="flex flex-1 items-start gap-3">
            <KeyRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">You are viewing Ngozi&apos;s account live, read only.</span> Every
              figure comes from Aevum. To sign as Ngozi, load the demo wallet (testnet key only).
              {bad && <span className="block text-destructive">That is not a key.</span>}
            </p>
          </div>
          <div className="flex gap-2">
            <Input
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              aria-label="Demo wallet key"
              placeholder="0x…"
              autoComplete="off"
              className="h-9 sm:w-48"
            />
            <Button type="submit" variant="outline" className="h-9">
              Load
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
