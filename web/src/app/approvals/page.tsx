"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, Check, Gauge, Send, ShieldCheck, ShieldOff, X } from "lucide-react";
import { NGN_PER_TUSD8, PER_BILL_CAP, categoryLabel, type Category } from "@earnmark/shared";
import { PendingCard, RefusalCard } from "@/components/feed";
import { PotIcon, toNaira } from "@/components/money";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Status, useDemo } from "@/lib/demo";
import { cn } from "@/lib/utils";

const ALL: Category[] = ["SCHOOL", "HEALTH", "CASH"];
const OFFERED: Category[] = ["HEALTH", "SCHOOL"];
const DAYS = [1, 7, 30];

function Rule({ icon: Icon, label, value }: { icon: typeof Gauge; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
      <span className="flex-1 text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium tabular">{value}</span>
    </div>
  );
}

function AgentCard() {
  const { state, wallet, own, busy, grant, revoke } = useDemo();
  const [pick, setPick] = useState<Category[]>(OFFERED);
  const [capText, setCapText] = useState<string | null>(null);
  const [days, setDays] = useState(30);
  const capNaira = capText ?? String(own ? 1500 : toNaira(PER_BILL_CAP));
  const cap = Math.round(((Number(capNaira) || 0) / NGN_PER_TUSD8) * 1e6);
  if (!state) return <Skeleton className="h-80 rounded-2xl" />;
  const m = state.mandate;
  const active = m.status === "active";
  const allowed = active ? m.categories : pick;
  const locked = !wallet || !!busy;
  const until = new Date(m.expiry * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div className="flex items-center gap-4 p-5">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[oklch(0.92_0.03_255)] text-base font-semibold text-[oklch(0.35_0.08_258)]">
          {own ? "A" : "E"}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{own ? "Your agent" : "Emeka's agent"}</h2>
          <p className="truncate text-sm text-muted-foreground"><a href="https://t.me/earnmark_bot" target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-foreground">
              @earnmark_bot
            </a>{" "}
            · pays bills from photos</p>
        </div>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={m.status}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.2 }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
              active ? "bg-success-soft text-success" : m.status === "revoked" ? "bg-danger-soft text-destructive" : "bg-muted text-muted-foreground",
            )}
          >
            <span className={cn("size-1.5 rounded-full", active ? "bg-success" : m.status === "revoked" ? "bg-destructive" : "bg-muted-foreground/50")} />
            {active ? "Active" : m.status === "revoked" ? "Switched off" : m.status === "expired" ? "Expired" : "Not allowed yet"}
          </motion.span>
        </AnimatePresence>
      </div>

      <div className="border-t border-border px-5 pt-4">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{active ? "Allowed" : "Choose what it may pay"}</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-3">
          {ALL.map((c) => {
            const on = allowed.includes(c);
            return (
              <li key={c}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={active}
                  onClick={() => setPick(on ? pick.filter((x) => x !== c) : [...pick, c])}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm",
                    on ? "border-border bg-background" : "border-dashed border-border text-muted-foreground",
                    !active && "cursor-pointer hover:border-input",
                  )}
                >
                <PotIcon category={c} size="sm" />
                <span className="flex-1 font-medium">{categoryLabel[c]}</span>
                {on ? (
                  <Check className="size-4 text-success" aria-label="allowed" />
                ) : (
                  <X className="size-4 text-muted-foreground/60" aria-label="not allowed" />
                )}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-2 divide-y divide-border">
          {active ? (
            <Rule icon={Gauge} label="Most per bill" value={`₦${Math.round(toNaira(m.perBillCap)).toLocaleString("en-NG")}`} />
          ) : (
            <label className="flex items-center gap-3 py-2">
              <Gauge className="size-4 text-muted-foreground" aria-hidden="true" />
              <span className="flex-1 text-sm text-muted-foreground">Most per bill (₦)</span>
              <Input inputMode="numeric" className="h-9 w-28 text-right tabular" value={capNaira} onChange={(e) => setCapText(e.target.value.replace(/\D/g, ""))} />
            </label>
          )}
          <Rule icon={ShieldCheck} label="Pays only" value="Verified billers, signed bills" />
          {active ? (
            <Rule icon={CalendarClock} label="Until" value={until} />
          ) : (
            <div className="flex items-center gap-3 py-2">
              <CalendarClock className="size-4 text-muted-foreground" aria-hidden="true" />
              <span className="flex-1 text-sm text-muted-foreground">For</span>
              <div className="flex gap-1" role="group" aria-label="How long">
                {DAYS.map((d) => (
                  <Button key={d} variant={d === days ? "default" : "outline"} className="h-9 px-3" aria-pressed={d === days} onClick={() => setDays(d)}>
                    {d === 1 ? "1 day" : `${d} days`}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t border-border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          {active ? "Switching off works from the next block, even mid-conversation." : "Anything above the limit comes to you first."}
        </p>
        {active ? (
          <Button variant="destructive" className="h-10 active:scale-[0.97]" onClick={revoke} disabled={locked}>
            <ShieldOff className="size-4" aria-hidden="true" />
            {busy === "revoke" ? "Switching off…" : "Switch agent off"}
          </Button>
        ) : (
          <Button className="h-10 active:scale-[0.97]" onClick={() => grant({ categories: pick, perBillCap: cap, days })} disabled={locked || !pick.length || !cap}>
            <ShieldCheck className="size-4" aria-hidden="true" />
            {busy === "grant" ? "Waiting for Aevum…" : "Sign and allow"}
          </Button>
        )}
      </div>
    </section>
  );
}

/** Own account only: connect the Telegram chat, and try to make the agent do something it must not. */
function TryIt() {
  const { own, busy, telegramUrl, connectTelegram, askAgent } = useDemo();
  const [target, setTarget] = useState("0x8f3a000000000000000000000000000000000001");
  if (!own) return null;
  return (
    <>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <h2 className="font-semibold">Use your agent on Telegram</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The link connects your chat to this account. Then send it a bill photo or reference.
        </p>
        <div className="mt-3">
          {telegramUrl ? (
            <a href={telegramUrl} target="_blank" rel="noreferrer" className={cn(buttonVariants(), "h-10")}>
              <Send className="size-4" aria-hidden="true" /> Open Telegram
            </a>
          ) : (
            <Button variant="outline" className="h-10" onClick={connectTelegram} disabled={!!busy}>
              <Send className="size-4" aria-hidden="true" /> Get my private link
            </Button>
          )}
        </div>
      </section>
      <form
        className="rounded-2xl border border-border bg-card p-5 shadow-card"
        onSubmit={(e) => {
          e.preventDefault();
          askAgent(target.trim());
        }}
      >
        <h2 className="font-semibold">Try to scam your agent</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Tell it to send money to any address. It will try, and the contract will refuse on chain.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input aria-label="Address to pay" className="h-10 font-mono text-xs" value={target} onChange={(e) => setTarget(e.target.value)} />
          <Button type="submit" variant="outline" className="h-10 shrink-0" disabled={!!busy || !/^0x[0-9a-fA-F]{40}$/.test(target.trim())}>
            {busy === "ask" ? "Trying…" : "Send to this address"}
          </Button>
        </div>
      </form>
    </>
  );
}

export default function Approvals() {
  const { state, wallet, busy, approve, reject } = useDemo();
  const quiet = state && state.pending.length === 0 && state.refusals.length === 0;

  return (
    <main className="mx-auto max-w-6xl px-5 pt-6 md:pt-10">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] md:text-3xl">Approvals</h1>
        <p className="mt-1 text-sm text-muted-foreground">Who can pay from your pots, and what is waiting for you.</p>
      </header>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex flex-col gap-4">
          <Status />
          <AgentCard />
          <TryIt />
        </div>
        <section className="flex flex-col gap-3" aria-label="Needs your attention">
          <h2 className="px-1 text-sm font-semibold">Needs your attention</h2>
          <AnimatePresence initial={false} mode="popLayout">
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
            {state?.refusals.map((r) => <RefusalCard key={r.hash} r={r} />)}
          </AnimatePresence>
          {!state && <Skeleton className="h-32 rounded-2xl" />}
          {quiet && (
            <div className="rounded-2xl border border-dashed border-input px-5 py-10 text-center">
              <ShieldCheck className="mx-auto size-6 text-success" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium">All clear</p>
              <p className="mt-1 text-sm text-muted-foreground">Bills above the limit and blocked payments show up here.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
