"use client";

import NumberFlow from "@number-flow/react";
import { GraduationCap, HeartPulse, Wallet, type LucideIcon } from "lucide-react";
import { NGN_PER_TUSD8, billers, type Category } from "@earnmark/shared";
import { cn } from "@/lib/utils";

export const toNaira = (units: number) => Math.round((units / 1e6) * NGN_PER_TUSD8);

const NGN = { style: "currency", currency: "NGN", minimumFractionDigits: 0, maximumFractionDigits: 0 } as const;

/** A naira figure that rolls when it changes. tUSD8 has 6 decimals. */
export function Naira({ units, className }: { units: number; className?: string }) {
  return <NumberFlow value={toNaira(units)} format={NGN} locales="en-NG" className={cn("tabular", className)} />;
}

export const tusd8Text = (units: number) =>
  `${(units / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 })} tUSD8`;

export const pots: Record<Category, { label: string; note: string; color: string; soft: string; icon: LucideIcon }> = {
  SCHOOL: {
    label: "School",
    note: "Fees, books, uniform",
    color: "var(--pot-school)",
    soft: "oklch(0.95 0.03 258)",
    icon: GraduationCap,
  },
  HEALTH: {
    label: "Health",
    note: "Hospital and medicine",
    color: "var(--pot-health)",
    soft: "oklch(0.95 0.025 192)",
    icon: HeartPulse,
  },
  CASH: {
    label: "Cash",
    note: "Only you can move it",
    color: "var(--pot-cash)",
    soft: "oklch(0.96 0.04 75)",
    icon: Wallet,
  },
};

export function PotIcon({ category, size = "md" }: { category: Category; size?: "sm" | "md" }) {
  const { icon: Icon, color, soft } = pots[category];
  return (
    <span
      className={cn("grid shrink-0 place-items-center rounded-full", size === "sm" ? "size-7" : "size-10")}
      style={{ background: soft, color }}
      aria-hidden="true"
    >
      <Icon className={size === "sm" ? "size-3.5" : "size-[18px]"} strokeWidth={2} />
    </span>
  );
}

export const billerOf = (wallet: string) =>
  Object.values(billers).find((b) => b.wallet.toLowerCase() === wallet.toLowerCase());

export const short =(hex: string, head = 6, tail = 4) => `${hex.slice(0, head)}…${hex.slice(-tail)}`;

/** Small caption that sits beside every naira figure. */
export const DemoRate = ({ className }: { className?: string }) => (
  <span className={cn("text-[11px] font-medium tracking-wide whitespace-nowrap text-muted-foreground", className)}>demo rate</span>
);
