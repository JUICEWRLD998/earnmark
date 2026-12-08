"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { txUrl } from "@earnmark/shared";
import { Seal } from "@/components/feed";
import { DemoRate, Naira, PotIcon, billerOf, pots, short, tusd8Text } from "@/components/money";
import { Skeleton } from "@/components/ui/skeleton";
import { Status, useDemo, type ChainState } from "@/lib/demo";

function Receipt({ r, fresh }: { r: ChainState["receipts"][number]; fresh: boolean }) {
  const biller = billerOf(r.biller);
  return (
    <motion.article
      layout
      initial={fresh ? { opacity: 0, y: -12 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-card"
    >
      <div className="flex items-start gap-4 p-5">
        <Seal animate={fresh} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{biller?.name ?? short(r.biller)}</p>
          <p className="text-sm text-muted-foreground">
            {r.ref ?? `Earlier bill ${short(r.billId, 8, 0)}`} · {biller ? "demo biller · verified" : "verified biller"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xl font-semibold tracking-[-0.02em]">
            <Naira units={r.units} />
          </p>
          <DemoRate />
        </div>
      </div>

      <div className="relative mx-5 border-t border-dashed border-input" aria-hidden="true">
        <span className="absolute -left-[29px] -top-2.5 size-5 rounded-full border border-border bg-background" />
        <span className="absolute -right-[29px] -top-2.5 size-5 rounded-full border border-border bg-background" />
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 p-5 text-sm">
        <dt className="text-muted-foreground">From</dt>
        <dd className="flex items-center justify-end gap-2">
          <PotIcon category={r.category} size="sm" />
          <span>
            {pots[r.category].label} pot
          </span>
        </dd>
        <dt className="text-muted-foreground">Pot</dt>
        <dd className="flex items-center justify-end gap-1.5 tabular">
          <span className="text-muted-foreground">
            <Naira units={r.before} />
          </span>
          <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <Naira units={r.after} />
        </dd>
        <dt className="text-muted-foreground">Paid in</dt>
        <dd className="text-right tabular">{tusd8Text(r.units)}</dd>
        <dt className="text-muted-foreground">Biller signature</dt>
        <dd className="text-right font-mono text-xs leading-5">{short(r.billerSignature, 12, 6)}</dd>
      </dl>

      <a
        href={txUrl(r.hash)}
        target="_blank"
        rel="noreferrer"
        className="flex items-center justify-between border-t border-border bg-muted/40 px-5 py-3 text-sm font-medium transition-colors hover:bg-muted"
      >
        <span>
          See it on the Aevum explorer <span className="font-mono text-xs text-muted-foreground">{short(r.hash, 8, 6)}</span>
        </span>
        <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden="true" />
      </a>
    </motion.article>
  );
}

export default function Receipts() {
  const { state } = useDemo();

  return (
    <main className="mx-auto max-w-2xl px-5 pt-6 md:pt-10">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] md:text-3xl">Receipts</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every bill paid from your pots, signed by the biller and recorded on Aevum.
        </p>
      </header>

      <div className="flex flex-col gap-4">
        <Status />
        {!state && [0, 1].map((i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}
        {state && state.receipts.length === 0 && (
          <div className="rounded-2xl border border-dashed border-input px-5 py-12 text-center">
            <p className="font-medium">No bills paid yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              When Emeka pays a bill, its receipt appears here within seconds.
            </p>
            <Link href="/biller" className="mt-4 inline-block text-sm font-medium underline underline-offset-4">
              See the open bills
            </Link>
          </div>
        )}
        <AnimatePresence initial={false}>
          {state?.receipts.map((r, i) => <Receipt key={r.billId} r={r} fresh={i === 0} />)}
        </AnimatePresence>
      </div>
    </main>
  );
}
