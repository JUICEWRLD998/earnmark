"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ChevronRight, Lock, Plus, Sparkles } from "lucide-react";
import { categoryLabel, startingPots, type Category } from "@earnmark/shared";
import { PendingCard, ReceiptRow, RefusalCard } from "@/components/feed";
import { DemoRate, Naira, PotIcon, pots, toNaira, tusd8Text } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Status, useDemo } from "@/lib/demo";
import { cn } from "@/lib/utils";

const CATS = Object.keys(startingPots) as Category[];
const NEEDED = CATS.reduce((sum, c) => sum + startingPots[c], 0);

function AgentStrip() {
  const { state } = useDemo();
  if (!state) return <Skeleton className="h-[68px] rounded-2xl" />;
  const m = state.mandate;
  const active = m.status === "active";
  return (
    <Link
      href="/approvals"
      className="group flex items-center gap-3.5 rounded-2xl border border-border bg-card p-3.5 shadow-card transition-colors hover:border-input"
    >
      <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-[oklch(0.92_0.03_255)] text-sm font-semibold text-[oklch(0.35_0.08_258)]">
        E
        <span
          className={cn(
            "absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-card",
            active ? "bg-success" : "bg-muted-foreground/40",
          )}
        />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Emeka&apos;s family agent</p>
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

function PotCard({ c, i }: { c: Category; i: number }) {
  const { state } = useDemo();
  const meta = pots[c];
  const units = state?.pots[c] ?? 0;
  const cap = Math.max(startingPots[c], units);
  const agentCan = state?.mandate.status === "active" && state.mandate.categories.includes(c);
  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1], delay: i * 0.05 }}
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
    </motion.article>
  );
}

/** Phones: one card, one row per pot, like a banking app's account list. */
function PotList() {
  const { state } = useDemo();
  return (
    <section aria-label="Pots" className="overflow-hidden rounded-2xl border border-border bg-card shadow-card sm:hidden">
      {CATS.map((c) => {
        const meta = pots[c];
        const units = state?.pots[c] ?? 0;
        const cap = Math.max(startingPots[c], units);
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
                {c === "CASH" ? "Only you can move it" : agentCan ? "Emeka's agent can pay bills" : meta.note}
              </p>
            </div>
          </div>
        );
      })}
    </section>
  );
}

function FundCard() {
  const { state, wallet, busy, fund } = useDemo();
  const short = state && state.walletUnits < NEEDED;
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div className="grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
            <Sparkles className="size-3.5" aria-hidden="true" /> One signature · no gas token needed
          </p>
          <h2 className="mt-1.5 text-lg font-semibold tracking-tight">Set aside ₦{toNaira(NEEDED).toLocaleString("en-NG")} for home</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {CATS.map((c) => `${pots[c].label} ₦${toNaira(startingPots[c]).toLocaleString("en-NG")}`).join(" · ")}
          </p>
        </div>
        <Button
          className="h-11 px-5 text-[15px] active:scale-[0.97]"
          onClick={fund}
          disabled={!wallet || !!busy || !state || !!short}
        >
          {busy === "fund" ? "Waiting for Aevum…" : "Sign and fund"}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
      {short && (
        <p className="border-t border-border bg-muted/50 px-5 py-2.5 text-xs text-muted-foreground">
          Your wallet holds {tusd8Text(state.walletUnits)}. Funding needs {tusd8Text(NEEDED)}.
        </p>
      )}
    </section>
  );
}

export default function Home() {
  const { state, wallet, busy, fund, approve, reject } = useDemo();
  const total = state ? CATS.reduce((sum, c) => sum + state.pots[c], 0) : 0;
  const empty = state !== null && total === 0;

  return (
    <main className="mx-auto max-w-6xl px-5 pt-6 md:pt-10">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Status />

          <section>
            <p className="text-sm text-muted-foreground">Hi Ngozi. Set aside for home</p>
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

          {empty && <FundCard />}

          <section aria-label="Pots" className="hidden gap-3 sm:grid sm:grid-cols-3">
            {CATS.map((c, i) => (
              <PotCard key={c} c={c} i={i} />
            ))}
          </section>
          <PotList />


          <AgentStrip />

          {!empty && state && (
            <Button
              variant="outline"
              className="h-10 self-start active:scale-[0.97]"
              onClick={fund}
              disabled={!wallet || !!busy || state.walletUnits < NEEDED}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add ₦{toNaira(NEEDED).toLocaleString("en-NG")}
            </Button>
          )}
        </div>

        <aside className="flex flex-col gap-3 lg:pt-[88px]">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold">Recent payments</h2>
            <Link href="/receipts" className="text-xs font-medium text-muted-foreground hover:text-foreground">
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
                No bills paid yet. When Emeka pays one, it lands here with the biller&apos;s signature.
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
