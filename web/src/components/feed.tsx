"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight, BadgeCheck, Clock3, ShieldX } from "lucide-react";
import { refusalText, txUrl } from "@earnmark/shared";
import type { ChainState } from "@/lib/demo";
import { DemoRate, Naira, PotIcon, billerOf, pots, short } from "@/components/money";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ease = [0.23, 1, 0.32, 1] as const;

type Receipt = ChainState["receipts"][number];
type Pending = ChainState["pending"][number];
type Refusal = ChainState["refusals"][number];

/** The biller's mark: their own signature, verified on chain. */
export function Seal({ className, animate = false }: { className?: string; animate?: boolean }) {
  return (
    <motion.span
      initial={animate ? { scale: 1.35, opacity: 0, rotate: -12 } : false}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ duration: 0.45, ease, delay: animate ? 0.15 : 0 }}
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full bg-success-soft text-success ring-1 ring-success/20 ring-offset-2 ring-offset-card",
        className,
      )}
      aria-hidden="true"
    >
      <BadgeCheck className="size-5" strokeWidth={2} />
    </motion.span>
  );
}

export function ReceiptRow({ r }: { r: Receipt }) {
  const biller = billerOf(r.biller);
  return (
    <Link
      href="/receipts"
      className="group flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/70"
    >
      <PotIcon category={r.category} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{biller?.name ?? short(r.biller)}</p>
        <p className="truncate text-xs text-muted-foreground">
          {r.ref ?? "Earlier bill"} · {pots[r.category].label} pot
        </p>
      </div>
      <span className="text-sm font-medium tabular">
        −<Naira units={r.units} />
      </span>
    </Link>
  );
}

/** The demo moment: a payment the contract refused, mined on chain with status 0. */
export function RefusalCard({ r, compact = false }: { r: Refusal; compact?: boolean }) {
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.15 } }}
      transition={{ duration: 0.4, ease }}
      className="relative overflow-hidden rounded-2xl border border-destructive/20 bg-card shadow-card"
    >
      <div className="absolute inset-y-0 left-0 w-1 bg-destructive" aria-hidden="true" />
      <div className={cn("flex gap-3.5 pl-5 pr-4", compact ? "py-3.5" : "py-4")}>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-danger-soft text-destructive" aria-hidden="true">
          <ShieldX className="size-5" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm font-semibold">Payment blocked</p>
            <motion.span
              initial={{ opacity: 0, scale: 1.25 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, ease, delay: 0.5 }}
              className="rounded-md border border-destructive/30 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wider text-destructive"
            >
              Refused on chain
            </motion.span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Someone asked for money to go to{" "}
            <span className="relative inline-block font-mono text-[13px] text-foreground">
              {short(r.address)}
              <motion.span
                aria-hidden="true"
                className="absolute inset-x-0 top-1/2 h-[1.5px] origin-left bg-destructive"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.35, ease, delay: 0.25 }}
              />
            </span>
            . {(refusalText as Record<string, string>)[r.reason] ?? r.reason}
          </p>
          {!compact && <p className="mt-1 text-sm font-medium text-foreground">Nothing left your pots.</p>}
          <a
            href={txUrl(r.hash)}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            See the refused transaction <ArrowUpRight className="size-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    </motion.article>
  );
}

export function PendingCard({
  p,
  onApprove,
  onReject,
  locked,
  busy,
}: {
  p: Pending;
  onApprove?: () => void;
  onReject?: () => void;
  locked?: boolean;
  busy?: string | null;
}) {
  const biller = billerOf(p.biller);
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 24, transition: { duration: 0.18 } }}
      transition={{ duration: 0.35, ease }}
      className="overflow-hidden rounded-2xl border border-warning/25 bg-card shadow-card"
    >
      <div className="flex items-center gap-2 border-b border-warning/15 bg-warning-soft px-4 py-2 text-xs font-medium text-warning">
        <Clock3 className="size-3.5" aria-hidden="true" />
        Waiting for you · above the agent&apos;s limit
      </div>
      <div className="flex items-start gap-3.5 p-4">
        <PotIcon category={p.category} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{biller?.name ?? short(p.biller)}</p>
          <p className="text-xs text-muted-foreground">
            {p.ref ?? "Bill"} · verified biller · signed bill
          </p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold tracking-tight">
            <Naira units={p.units} />
          </p>
          <DemoRate />
        </div>
      </div>
      {onApprove && (
        <div className="flex gap-2 px-4 pb-4">
          <Button className="h-10 flex-1 active:scale-[0.97]" onClick={onApprove} disabled={locked}>
            {busy === "approve" ? "Paying…" : "Approve and pay"}
          </Button>
          <Button variant="outline" className="h-10 active:scale-[0.97]" onClick={onReject} disabled={locked}>
            {busy === "reject" ? "Rejecting…" : "Reject"}
          </Button>
        </div>
      )}
    </motion.article>
  );
}
