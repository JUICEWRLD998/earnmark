"use client";

/**
 * The sender's side. State comes from the chain through the service; actions are signed in the browser
 * by the demo wallet and submitted by the relayer, so the sender never needs a gas token.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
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
import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { generatePrivateKey, privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";

const SERVICE = process.env.NEXT_PUBLIC_AGENTS_URL || "http://localhost:8787";
const KEY = "earnmark:demo-wallet";
/** Ngozi's account, shown read-only to anyone who has not opened their own. */
const DEMO_SENDER = "0x579c34Ed97F8e94db8798128413d6d6aadDd397a";

export interface Rules {
  categories: Category[];
  perBillCap: number;
  days: number;
}

export interface IssuedBill {
  ref: string;
  biller: "stlukes" | "holychild";
  units: number;
}

export async function issueBill(biller: string, amount: number): Promise<IssuedBill> {
  const res = await fetch(`${SERVICE}/issue`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ biller, amount }),
  });
  const out = await res.json();
  if (!out.ok) throw new Error(out.error);
  return out.bill;
}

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
  /** True when this browser has its own account (not the shared demo one). */
  own: boolean;
  createAccount: () => void;
  getTestMoney: () => void;
  leave: () => void;
  telegramUrl: string | null;
  connectTelegram: () => void;
  /** Ask your agent to pay a bill reference, or a bare address to test that it cannot. */
  askAgent: (target: string) => void;
  busy: string | null;
  last: { error?: string; hash?: Hex } | null;
  fund: (amounts?: Record<Category, number>) => void;
  grant: (rules?: Rules) => void;
  revoke: () => void;
  approve: (billId: Hex) => void;
  reject: (billId: Hex) => void;
}

const Context = createContext<Demo | null>(null);

const SERVICE_ERRORS: Record<string, string> = {
  OutOfTestMoney: "We have run out of test tUSD8 for new accounts.",
  AlreadyStarted: "This account already has test money.",
  TooManyRequests: "Too many requests. Try again in a while.",
  UnknownBill: "No biller issued that reference.",
};

const DONE: Record<string, string> = {
  fund: "Pots funded",
  grant: "Your agent can pay",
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
  const [telegramUrl, setTelegramUrl] = useState<string | null>(null);
  const own = !!wallet && wallet.address !== DEMO_SENDER;
  const sender = wallet?.address ?? DEMO_SENDER;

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

  // Replies can arrive after the account changed: only the current account's may be shown.
  const current = useRef<string>(sender);
  current.current = sender;

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`${SERVICE}/state?sender=${sender}`);
      if (!res.ok) throw new Error();
      const next: ChainState = await res.json();
      if (current.current !== sender) return;
      setState(next);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [sender]);

  useEffect(() => {
    // Never show one account's figures while loading another's.
    setState((s) => (s && s.sender !== sender ? null : s));
    setTelegramUrl(null);
  }, [sender]);

  useEffect(() => {
    // The next poll starts after the last one ends, so slow answers never pile up.
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      await refresh();
      if (!stopped) timer = setTimeout(tick, 3000);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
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

  /** A request to the service outside the relayer, with the same busy and toast handling. */
  const request = async (label: string, waiting: string, path: string, body: () => Promise<object>, done: (out: any, id: string | number) => void) => {
    if (busy) return;
    setBusy(label);
    const id = toast.loading(waiting);
    try {
      const res = await fetch(`${SERVICE}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(await body()),
      });
      const out = await res.json();
      if (out.ok) done(out, id);
      else toast.error("Not done", { id, description: SERVICE_ERRORS[out.error] ?? `Not done (${out.error}).` });
      await refresh();
    } catch {
      toast.error("No answer", { id, description: "The service did not answer. Check your receipts before trying again." });
    } finally {
      setBusy(null);
    }
  };

  const view = (hash?: Hex) => (hash ? { label: "View", onClick: () => window.open(txUrl(hash), "_blank", "noopener") } : undefined);

  const starter = (address: Address) =>
    request("starter", "Sending you test money…", "/start", async () => ({ address }), (out, id) =>
      toast.success("₦3,000 of test money is in your wallet", { id, description: "Now set it aside in your pots.", action: view(out.hash) }),
    );

  const askAgent = (target: string) => {
    if (!wallet) return;
    void request(
      "ask",
      "Your agent is trying…",
      "/pay",
      async () => ({
        sender: wallet.address,
        target,
        signature: await wallet.signMessage({ message: `Earnmark: ask my agent to pay ${target} (${wallet.address})` }),
      }),
      ({ outcome }, id) => {
        const why = (refusalText as Record<string, string>)[outcome.reason] ?? outcome.reason;
        if (outcome.kind === "paid") toast.success("Your agent paid it", { id, action: view(outcome.hash) });
        else if (outcome.kind === "pending") toast.info("Waiting for your approval", { id, description: why, action: view(outcome.hash) });
        else toast.error("Refused", { id, description: why, action: view(outcome.hash) });
      },
    );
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
    own,
    createAccount: () => {
      const key = generatePrivateKey();
      loadKey(key);
      void starter(privateKeyToAccount(key).address);
    },
    getTestMoney: () => {
      if (wallet) void starter(wallet.address);
    },
    leave: () => {
      localStorage.removeItem(KEY);
      setWallet(null);
    },
    telegramUrl,
    connectTelegram: () => {
      if (!wallet) return;
      void request(
        "telegram",
        "Making your private link…",
        "/link",
        async () => ({
          sender: wallet.address,
          signature: await wallet.signMessage({ message: `Earnmark: connect Telegram to ${wallet.address}` }),
        }),
        (out, id) => {
          setTelegramUrl(out.url);
          toast.success("Link ready", { id, description: "Tap Open Telegram, then press Start." });
        },
      );
    },
    askAgent,
    busy,
    last,
    fund: (chosen = startingPots) =>
      act("fund", "deposit", async (w) => {
        const cats = (Object.keys(chosen) as Category[]).filter((c) => chosen[c] > 0);
        const categories = cats.map(categoryId);
        const amounts = cats.map((c) => BigInt(chosen[c]));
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
    grant: (rules = { categories: ["HEALTH", "SCHOOL"], perBillCap: PER_BILL_CAP, days: 30 }) =>
      act("grant", "grant", async (w, s) => {
        const categories = rules.categories.map(categoryId);
        const message = { sender: w.address, agent: s.agent, perBillCap: BigInt(rules.perBillCap), expiry: nowSeconds() + BigInt(rules.days) * 86_400n, nonce: newNonce() };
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
  const { offline, wallet, own, state, busy, loadKey, createAccount, getTestMoney, leave } = useDemo();
  const [key, setKey] = useState("");
  const [bad, setBad] = useState(false);
  const [asking, setAsking] = useState(false);
  const broke = own && state && state.walletUnits === 0 && Object.values(state.pots).every((v) => v === 0);

  return (
    <>
      {offline && (
        <div className="flex items-center gap-3 rounded-xl border border-warning/25 bg-warning-soft px-4 py-3 text-sm" role="status">
          <WifiOff className="size-4 shrink-0 text-warning" aria-hidden="true" />
          The service is not answering. Figures may be out of date.
        </div>
      )}
      {!wallet && (
        <div className="rounded-xl border border-border bg-card p-4 shadow-card">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <p className="flex-1 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">You are looking at Ngozi&apos;s account, live.</span> Open your
              own to set money aside, choose the rules and test the agent. No wallet app needed.
            </p>
            <Button className="h-10 shrink-0 active:scale-[0.97]" onClick={createAccount} disabled={!!busy}>
              Open my account
            </Button>
          </div>
          {asking ? (
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setBad(!loadKey(key));
              }}
            >
              <Input
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                aria-label="Demo wallet key"
                placeholder="Demo key 0x…"
                autoComplete="off"
                className="h-9 sm:max-w-64"
              />
              <Button type="submit" variant="outline" className="h-9">
                Load
              </Button>
              {bad && <span className="self-center text-xs text-destructive">That is not a key.</span>}
            </form>
          ) : (
            <button type="button" className="mt-2 text-xs text-muted-foreground underline-offset-4 hover:underline" onClick={() => setAsking(true)}>
              I have the demo key
            </button>
          )}
        </div>
      )}
      {own && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>Your test account {wallet!.address.slice(0, 6)}…{wallet!.address.slice(-4)}, kept in this browser.</span>
          <button type="button" className="underline underline-offset-4 hover:text-foreground" onClick={leave}>
            Back to the demo
          </button>
        </p>
      )}
      {broke && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-sm shadow-card">
          <span>Your wallet is empty.</span>
          <Button variant="outline" className="h-9" onClick={getTestMoney} disabled={!!busy}>
            Get test money
          </Button>
        </div>
      )}
    </>
  );
}
