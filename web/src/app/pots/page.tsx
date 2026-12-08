"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ChevronRight, Lock, Plus, Sparkles } from "lucide-react";
import { NGN_PER_TUSD8, categoryLabel, startingPots, type Category } from "@earnmark/shared";
import { PendingCard, ReceiptRow, RefusalCard } from "@/components/feed";
import { DemoRate, Naira, PotIcon, pots, toNaira, tusd8Text } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Status, useDemo } from "@/lib/demo";
import { cn } from "@/lib/utils";

const CATS = Object.keys(startingPots) as Category[];

/** The bar shows what is left of everything set aside in a pot. */
const spentFrom = (state: ReturnType<typeof useDemo>["state"], c: Category) =>
  state?.receipts.filter((r) => r.category === c).reduce((sum, r) => sum + r.units, 0) ?? 0;

const toUnits = (naira: string) => Math.max(0, Math.round(((Number(naira) || 0) / NGN_PER_TUSD8) * 1e6));

function AgentStrip() {
  const { state, own } = useDemo();
  if (!state) return <Skeleton className="h-[68px] rounded-2xl" />;
  const m = state.mandate;
  const active = m.status === "active";
  return (
    <Link
      href="/approvals"
      className="group flex items-center gap-3.5 rounded-2xl border border-border bg-card p-3.5 shadow-card transition-colors hover:border-input"
    >
      <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-[oklch(0.92_0.03_255)] text-sm font-semibold text-[oklch(0.35_0.08_258)]">
        {own ? "A" : "E"}
        <span
          className={cn(
            "absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-card",
            active ? "bg-success" : "bg-muted-foreground/40",
          )}
        />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{own ? "Your agent" : "Emeka's family agent"}</p>
        <p className="truncate text-xs text-muted-foreground">
          {active
            ? `Can pay ${m.categories.map((c) => categoryLabel[c]).join(" and ")} bills · up to ₦${toNaira(m.perBillCap).toLocaleString("en-NG")} each`
            : m.status === "revoked"
              ? "Switched off. It cannot pay anything."
              : m.status === "expired"
                ? "Permission expired"
                : "Not allowed to pay yet"}
        </p>
      </div>
      <span
        className={cn(
          "rounded-full px-2 py-0.5 text-[11px] font-medium",
          active ? "bg-success-soft text-success" : "bg-muted text-muted-foreground",
        )}
      >
        {active ? "Active" : m.status === "none" ? "Off" : m.status === "revoked" ? "Revoked" : "Expired"}
      </span>
      <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}

function PotCard({ c }: { c: Category }) {
  const { state } = useDemo();
  const meta = pots[c];
  const units = state?.pots[c] ?? 0;
  const cap = units + spentFrom(state, c);
  const agentCan = state?.mandate.status === "active" && state.mandate.categories.includes(c);
  return (
    <article
      className="relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-card"
    >
      <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: meta.color }} aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <PotIcon category={c} />
        {c === "CASH" ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            <Lock className="size-3" aria-hidden="true" /> Only you
          </span>
        ) : agentCan ? (
          <span className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success">Agent can pay</span>
        ) : null}
      </div>
      <p className="mt-4 text-sm font-medium">{meta.label}</p>
      <p className="text-xs text-muted-foreground">{meta.note}</p>
      <div className="mt-3 flex items-baseline gap-2">
        {state ? (
          <span className="text-2xl font-semibold tracking-[-0.02em]">
            <Naira units={units} />
          </span>
        ) : (
          <Skeleton className="h-8 w-28" />
        )}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <motion.div
          className="h-full origin-left rounded-full"
          style={{ background: meta.color }}
          initial={false}
          animate={{ scaleX: cap ? units / cap : 0 }}
          transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
        />
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground tabular">{tusd8Text(units)}</p>
    </article>
  );
}

/** Phones: one card, one row per pot, like a banking app's account list. */
function PotList() {
  const { state, own } = useDemo();
  return (
    <section aria-label="Pots" className="overflow-hidden rounded-2xl border border-border bg-card shadow-card sm:hidden">
      {CATS.map((c) => {
        const meta = pots[c];
        const units = state?.pots[c] ?? 0;
        const cap = units + spentFrom(state, c);
        const agentCan = state?.mandate.status === "active" && state.mandate.categories.includes(c);
        return (
          <div key={c} className="flex items-center gap-3.5 border-b border-border px-4 py-3.5 last:border-0">
            <PotIcon category={c} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[15px] font-medium">{meta.label}</p>
                {state ? (
                  <span className="text-[15px] font-semibold">
                    <Naira units={units} />
                  </span>
                ) : (
                  <Skeleton className="h-5 w-20" />
                )}
              </div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <motion.div
                  className="h-full origin-left rounded-full"
                  style={{ background: meta.color }}
                  initial={false}
                  animate={{ scaleX: cap ? units / cap : 0 }}
                  transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
                />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {c === "CASH" ? "Only you can move it" : agentCan ? `${own ? "Your" : "Emeka's"} agent can pay bills` : meta.note}
              </p>
            </div>
          </div>
        );
      })}
    </section>
  );
}

function FundCard() {
  const { state, wallet, own, busy, fund } = useDemo();
  const [typed, setTyped] = useState<Partial<Record<Category, string>>>({});
  if (!state) return null;
  // Suggest a split that fits the wallet: the demo amounts, or half, a third and the rest of what a visitor has.
  const have = state.walletUnits;
  const suggest: Record<Category, number> = own
    ? { SCHOOL: Math.floor(have * 0.5), HEALTH: Math.floor(have * 0.333), CASH: Math.floor(have * 0.166) }
    : startingPots;
  const value = (c: Category) => typed[c] ?? String(Math.floor(toNaira(suggest[c])));
  const chosen = Object.fromEntries(
    CATS.map((c) => [c, typed[c] === undefined ? suggest[c] : toUnits(typed[c]!)]),
  ) as Record<Category, number>;
  const total = CATS.reduce((sum, c) => sum + chosen[c], 0);
  const over = total > have;

  return (
    <form
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-card"
      onSubmit={(e) => {
        e.preventDefault();
        fund(chosen);
      }}
    >
      <div className="p-5">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
          <Sparkles className="size-3.5" aria-hidden="true" /> One signature · no gas token needed
        </p>
        <h2 className="mt-1.5 text-lg font-semibold tracking-tight">Set money aside for home</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {CATS.map((c) => (
            <label key={c} className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">{pots[c].label} (₦)</span>
              <Input
                inputMode="numeric"
                className="h-10 tabular"
                value={value(c)}
                onChange={(e) => setTyped({ ...typed, [c]: e.target.value.replace(/\D/g, "") })}
              />
            </label>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2 border-t border-border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className={cn("text-xs", over ? "text-destructive" : "text-muted-foreground")}>
          ₦{toNaira(total).toLocaleString("en-NG", { maximumFractionDigits: 0 })} of ₦
          {toNaira(have).toLocaleString("en-NG", { maximumFractionDigits: 0 })} in your wallet (demo rate)
        </p>
        <Button type="submit" className="h-10 px-5 active:scale-[0.97]" disabled={!wallet || !!busy || over || total === 0}>
          {busy === "fund" ? "Waiting for Aevum…" : "Sign and fund"}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </form>
  );
}

export default function Home() {
  const { state, wallet, own, busy, approve, reject } = useDemo();
  const [adding, setAdding] = useState(false);
  const total = state ? CATS.reduce((sum, c) => sum + state.pots[c], 0) : 0;
  const empty = state !== null && total === 0;

  return (
    <main className="mx-auto max-w-6xl px-5 pt-6 md:pt-10">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Status />

          <section>
            <p className="text-sm text-muted-foreground">{own ? "Set aside for home" : "Hi Ngozi. Set aside for home"}</p>
            <div className="mt-1 flex items-baseline gap-3">
              {state ? (
                <h1 className="text-[44px] font-semibold leading-none tracking-[-0.035em] md:text-[56px]">
                  <Naira units={total} />
                </h1>
              ) : (
                <Skeleton className="h-12 w-52" />
              )}
              <DemoRate />
            </div>
            {state && (
              <p className="mt-2 text-sm text-muted-foreground tabular">
                {tusd8Text(total)} in pots · {tusd8Text(state.walletUnits)} in your wallet
              </p>
            )}
          </section>

          <AnimatePresence initial={false}>
            {state?.pending.map((p) => (
              <PendingCard
                key={p.billId}
                p={p}
                onApprove={() => approve(p.billId)}
                onReject={() => reject(p.billId)}
                locked={!wallet || !!busy}
                busy={busy}
              />
            ))}
            {state?.refusals.slice(0, 1).map((r) => <RefusalCard key={r.hash} r={r} compact />)}
          </AnimatePresence>

          {state && state.walletUnits > 0 && (empty || adding) && <FundCard />}

          <section aria-label="Pots" className="hidden gap-3 sm:grid sm:grid-cols-3">
            {CATS.map((c) => (
              <PotCard key={c} c={c} />
            ))}
          </section>
          <PotList />

          <AgentStrip />

          {!empty && state && state.walletUnits > 0 && !adding && (
            <Button variant="outline" className="h-10 self-start active:scale-[0.97]" onClick={() => setAdding(true)} disabled={!wallet}>
              <Plus className="size-4" aria-hidden="true" />
              Add money
            </Button>
          )}
        </div>

        <aside className="flex flex-col gap-3 lg:pt-[88px]">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold">Recent payments</h2>
            <Link href="/receipts" className="-my-2 py-2 text-xs font-medium text-muted-foreground hover:text-foreground">
              All receipts
            </Link>
          </div>
          <div className="rounded-2xl border border-border bg-card p-2 shadow-card">
            {!state ? (
              <div className="flex flex-col gap-2 p-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            ) : state.receipts.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                No bills paid yet. When your agent pays one, it lands here with the biller&apos;s signature.
              </p>
            ) : (
              state.receipts.slice(0, 5).map((r) => <ReceiptRow key={r.billId} r={r} />)
            )}
          </div>
          <p className="px-1 text-xs leading-relaxed text-muted-foreground">
            Money in School and Health can only reach a verified school or hospital, against a bill they signed. Not even
            the agent can send it anywhere else.
          </p>
        </aside>
      </div>
    </main>
  );
}
