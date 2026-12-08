"use client";

import { ArrowUpRight, BadgeCheck, Building2, FileSignature } from "lucide-react";
import { addressUrl, billers, demoBills, tusd8 } from "@earnmark/shared";
import { DemoRate, Naira, PotIcon, pots } from "@/components/money";
import { useDemo } from "@/lib/demo";
import { cn } from "@/lib/utils";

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
                    {paid ? "Paid" : waiting ? "Waiting for Ngozi" : "Open"}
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
