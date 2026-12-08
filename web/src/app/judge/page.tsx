import type { Metadata } from "next";
import { ArrowUpRight, CircleCheck, CircleX } from "lucide-react";
import { addressUrl, addresses, liveProof, txUrl } from "@earnmark/shared";

export const metadata: Metadata = { title: "Proof on chain" };

const contracts = [
  ["Earnmark", addresses.earmark],
  ["ERC-8004 Identity", addresses.identity],
  ["ERC-8004 Validation", addresses.validation],
  ["ERC-8004 Reputation", addresses.reputation],
] as const;

export default function Judge() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-10 md:py-14">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Aevum testnet · no wallet needed</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.02em]">Proof on chain</h1>
      <p className="mt-2 text-muted-foreground">
        Real transactions from 2026-12-08. The refused ones are mined with status 0, so anyone can check them.
      </p>

      <ol className="mt-8 overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        {liveProof.map((p, i) => (
          <li key={p.hash} className="border-b border-border last:border-0">
            <a
              href={txUrl(p.hash)}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-muted/60"
            >
              <span className="w-5 font-mono text-xs text-muted-foreground">{i + 1}</span>
              {p.refused ? (
                <CircleX className="size-5 shrink-0 text-destructive" aria-label="refused" />
              ) : (
                <CircleCheck className="size-5 shrink-0 text-success" aria-label="success" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{p.title}</span>
                <span className="block truncate font-mono text-xs text-muted-foreground">{p.hash}</span>
              </span>
              <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ol>

      <h2 className="mt-10 text-sm font-semibold">Contracts</h2>
      <dl className="mt-3 overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        {contracts.map(([name, address]) => (
          <div key={address} className="flex items-center justify-between gap-4 border-b border-border px-5 py-3.5 last:border-0">
            <dt className="text-sm">{name}</dt>
            <dd>
              <a
                href={addressUrl(address)}
                target="_blank"
                rel="noreferrer"
                className="-my-1.5 inline-block py-1.5 font-mono text-xs text-muted-foreground hover:text-foreground"
              >
                {address.slice(0, 10)}…{address.slice(-8)}
              </a>
            </dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
