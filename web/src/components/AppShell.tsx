"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Building2, Home, ReceiptText, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { useDemo } from "@/lib/demo";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/pots", label: "Home", icon: Home },
  { href: "/approvals", label: "Approvals", icon: ShieldCheck },
  { href: "/receipts", label: "Receipts", icon: ReceiptText },
  { href: "/biller", label: "Billers", icon: Building2 },
];

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-md outline-offset-4" aria-label="Earnmark home">
      <span className="relative grid size-7 place-items-center rounded-[9px] bg-ink" aria-hidden="true">
        <span className="h-3 w-[3px] rounded-full bg-primary-foreground" />
        <span className="absolute right-[5px] top-[5px] size-[5px] rounded-full bg-[oklch(0.72_0.14_155)]" />
      </span>
      <span className="text-[15px] font-semibold tracking-[-0.01em]">Earnmark</span>
    </Link>
  );
}

function Account() {
  const { wallet, state } = useDemo();
  const waiting = state?.pending.length ?? 0;
  return (
    <div className="flex items-center gap-2.5">
      <span className="hidden items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground sm:inline-flex">
        <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
        Aevum testnet
      </span>
      <span
        className="relative grid size-8 place-items-center rounded-full bg-[oklch(0.9_0.04_60)] text-xs font-semibold text-[oklch(0.35_0.06_50)]"
        title={wallet ? `Test wallet ${wallet.address}` : "Ngozi · read only"}
      >
        {wallet && wallet.address !== "0x579c34Ed97F8e94db8798128413d6d6aadDd397a" ? "ME" : "NA"}
        {waiting > 0 && (
          <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-background bg-warning" />
        )}
      </span>
    </div>
  );
}

function AppNav() {
  const pathname = usePathname();
  const { state } = useDemo();
  const waiting = state?.pending.length ?? 0;
  return (
    <>
      <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
        {tabs.map((t) => {
          const active = pathname === t.href;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {active && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 rounded-full border border-border bg-card shadow-card"
                  transition={{ type: "spring", duration: 0.35, bounce: 0.1 }}
                />
              )}
              <span className="relative inline-flex items-center gap-1.5">
                {t.label}
                {t.href === "/approvals" && waiting > 0 && (
                  <span className="grid h-4 min-w-4 place-items-center rounded-full bg-warning px-1 text-[10px] font-semibold text-white">
                    {waiting}
                  </span>
                )}
              </span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}

/** Phone tab bar. Lives outside the header: the header's blur would pin a fixed child to the header. */
function TabBar() {
  const pathname = usePathname();
  const { state } = useDemo();
  const waiting = state?.pending.length ?? 0;
  return (
    <>
      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <ul className="mx-auto grid max-w-md grid-cols-4">
          {tabs.map((t) => {
            const active = pathname === t.href;
            const Icon = t.icon;
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                    active ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  <span className="relative">
                    <Icon className="size-5" strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
                    {t.href === "/approvals" && waiting > 0 && (
                      <span className="absolute -right-1.5 -top-1 size-2.5 rounded-full border-2 border-card bg-warning" />
                    )}
                  </span>
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const inApp = tabs.some((t) => t.href === pathname);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-6 px-5">
          <Brand />
          {inApp ? (
            <>
              <AppNav />
              <Account />
            </>
          ) : (
            <Link
              href="/pots"
              className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-transform active:scale-[0.97]"
            >
              Open the app
            </Link>
          )}
        </div>
      </header>

      <div className={cn("flex-1", inApp && "pb-20 md:pb-0")}>{children}</div>
      {inApp && <TabBar />}

      <footer className={cn("border-t border-border/70", inApp && "mb-16 md:mb-0")}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-6 text-xs text-muted-foreground">
          <span>Aevum testnet only. No real money moves. Billers and the naira rate are for the demo.</span>
          <span className="flex gap-4">
            <a href="https://t.me/earnmark_bot" target="_blank" rel="noreferrer" className="-my-2 py-2 underline-offset-4 hover:text-foreground hover:underline">
              Telegram agent
            </a>
            <Link href="/judge" className="-my-2 py-2 underline-offset-4 hover:text-foreground hover:underline">
              Proof on chain
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
