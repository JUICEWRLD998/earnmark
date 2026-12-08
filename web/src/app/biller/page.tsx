"use client";

import { useState } from "react";
import { ArrowUpRight, BadgeCheck, Building2, FileSignature, Send } from "lucide-react";
import { addressUrl, billers, demoBills, tusd8 } from "@earnmark/shared";
import { DemoRate, Naira, PotIcon, pots } from "@/components/money";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { issueBill, useDemo, type IssuedBill } from "@/lib/demo";
import { cn } from "@/lib/utils";

/** The biller's own desk: make a new bill for any amount, then have an agent pay it. */
function Desk() {
  const { own, busy, askAgent, state } = useDemo();
  const [biller, setBiller] = useState<keyof typeof billers>("stlukes");
  const [amount, setAmount] = useState("600");
  const [made, setMade] = useState<IssuedBill | null>(null);
  const [error, setError] = useState("");
  const paid = made && state?.receipts.some((r) => r.units === made.units && r.biller === billers[made.biller].wallet);

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <form
        className="grid gap-3 p-5 md:grid-cols-[1fr_180px_auto] md:items-end"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          const bill = await issueBill(biller, Number(amount)).catch(() => null);
          if (bill) setMade(bill);
          else setError("Could not issue the bill. Use an amount from ₦100 to ₦100,000.");
        }}
      >
        <div>
          <h2 className="font-semibold">Issue a bill as the biller</h2>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Biller">
            {(Object.keys(billers) as (keyof typeof billers)[]).map((id) => (
              <Button key={id} type="button" variant={id === biller ? "default" : "outline"} className="h-10" aria-pressed={id === biller} onClick={() => setBiller(id)}>
                {billers[id].name}
              </Button>
            ))}
          </div>
        </div>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Amount (₦)</span>
          <Input inputMode="numeric" className="h-10 tabular" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
        </label>
        <Button type="submit" className="h-10" disabled={!amount}>
          Issue bill
        </Button>
        {error && <p className="text-xs text-destructive md:col-span-3">{error}</p>}
      </form>
      {made && (
        <div className="flex flex-col gap-3 border-t border-border bg-muted/40 p-5 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">{billers[made.biller].name} · demo biller</p>
            <p className="mt-0.5 font-mono text-base font-semibold break-all">{made.ref}</p>
            <p className="text-sm text-muted-foreground">
              <Naira units={made.units} /> <DemoRate />
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={`https://t.me/earnmark_bot?start=bill_${made.ref}`} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline" }), "h-10")}>
              <Send className="size-4" aria-hidden="true" /> Send to Telegram agent
            </a>
            {own && (
              <Button className="h-10" onClick={() => askAgent(made.ref)} disabled={!!busy || !!paid}>
                {paid ? "Paid" : busy === "ask" ? "Paying…" : "Ask my agent to pay"}
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default function Biller() {
  const { state } = useDemo();

  return (
    <main className="mx-auto max-w-6xl px-5 pt-6 md:pt-10">
      <header className="mb-6 max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] md:text-3xl">Billers</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The school and the hospital sign their own bills. The family agent buys the signed copy for {tusd8(2_000)}, so a
          photo can never change who gets paid or how much.
        </p>
      </header>

      <Desk />

      <section className="grid gap-5 md:grid-cols-2">
        {demoBills.map((b) => {
          const biller = billers[b.biller];
          const paid = state?.receipts.some((r) => r.ref === b.ref);
          const waiting = state?.pending.some((p) => p.ref === b.ref);
          return (
            <article key={b.ref} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-card">
              <div className="flex items-center gap-3 border-b border-border p-5">
                <span className="grid size-10 place-items-center rounded-xl bg-muted text-foreground" aria-hidden="true">
                  <Building2 className="size-5" strokeWidth={1.8} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{biller.name}</p>
                  <a
                    href={addressUrl(biller.wallet)}
                    target="_blank"
                    rel="noreferrer"
                    className="-my-1 inline-flex items-center gap-1 py-1 text-xs text-success hover:underline"
                  >
                    <BadgeCheck className="size-3.5" aria-hidden="true" /> Verified on Aevum · demo biller
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Bill {b.ref}</p>
                    <p className="mt-1 text-sm">{b.item}</p>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-medium",
                      paid
                        ? "bg-success-soft text-success"
                        : waiting
                          ? "bg-warning-soft text-warning"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    {paid ? "Paid" : waiting ? "Waiting for approval" : "Open"}
                  </span>
                </div>

                <div className="mt-6 flex items-end justify-between gap-4">
                  <div>
                    <p className="text-3xl font-semibold tracking-[-0.03em]">
                      <Naira units={b.units} />
                    </p>
                    <DemoRate />
                  </div>
                  <span className="flex items-center gap-2 text-sm text-muted-foreground">
                    <PotIcon category={b.category} size="sm" /> {pots[b.category].label}
                  </span>
                </div>

                <div className="mt-6 flex items-center gap-2.5 rounded-xl bg-muted/60 px-3.5 py-2.5 text-xs text-muted-foreground">
                  <FileSignature className="size-4 shrink-0" aria-hidden="true" />
                  Signed with the biller&apos;s own key. Bound to one payer, one amount, one reference.
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}
