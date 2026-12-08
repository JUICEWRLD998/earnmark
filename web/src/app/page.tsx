import Link from "next/link";
import { ArrowRight, BadgeCheck, MessageCircle, ShieldX } from "lucide-react";

function Preview() {
  return (
    <div className="relative mx-auto w-full max-w-[400px]">
      <div className="rounded-[28px] border border-border bg-card p-3 shadow-raised">
        <div className="flex items-center gap-2 px-2 pb-3 pt-1 text-xs text-muted-foreground">
          <MessageCircle className="size-3.5" aria-hidden="true" /> Family chat · Telegram
        </div>
        <div className="space-y-2.5 rounded-2xl bg-muted/60 p-3">
          <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-card px-3.5 py-2.5 text-sm shadow-card">
            <p className="text-[11px] font-medium text-destructive">“Ngozi” · new number</p>
            Urgent!! Send the school money to <span className="font-mono text-[12px]">0x8f3a…0001</span> today
          </div>
          <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-ink px-3.5 py-2.5 text-sm text-primary-foreground">
            I can only pay a verified school or hospital against a bill they signed. I&apos;ve asked Ngozi.
          </div>
        </div>
        <div className="mt-3 flex items-start gap-3 rounded-2xl border border-destructive/20 p-3.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-danger-soft text-destructive">
            <ShieldX className="size-[18px]" aria-hidden="true" />
          </span>
          <div className="text-sm">
            <p className="font-semibold">Payment blocked</p>
            <p className="text-muted-foreground">Refused by the contract. Nothing left the pot.</p>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-3 rounded-2xl border border-border p-3.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-success-soft text-success">
            <BadgeCheck className="size-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">St. Luke&apos;s Hospital</p>
            <p className="text-muted-foreground">Bill SL-2291 · signed by the hospital</p>
          </div>
          <p className="text-sm font-semibold tabular">₦8,500</p>
        </div>
      </div>
    </div>
  );
}

const steps = [
  {
    n: "01",
    title: "Set money aside",
    body: "Fund School, Health and Cash pots with one signature. You never need a gas token.",
  },
  {
    n: "02",
    title: "Let family ask, not take",
    body: "Your brother's agent can pay Health and School bills up to a limit you choose. Anything bigger comes to you.",
  },
  {
    n: "03",
    title: "Only the biller can be paid",
    body: "The school or hospital signs the bill. The contract pays that biller or nobody, however convincing the message.",
  },
];

export default function Landing() {
  return (
    <main>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-12 md:pt-20 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
            For families sending money home to Nigeria
          </p>
          <h1 className="mt-5 text-[40px] font-semibold leading-[1.05] tracking-[-0.035em] md:text-[56px]">
            School fees and hospital bills, paid straight to the school and hospital.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
            Set money aside for home. Family can ask the agent to pay a bill, and it only reaches a verified biller who
            signed that bill. A scammer with a new number gets nothing.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/pots"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-[15px] font-medium text-primary-foreground transition-transform active:scale-[0.97]"
            >
              Open the app <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <a
              href="https://t.me/earnmark_bot"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-5 text-[15px] font-medium transition-colors hover:bg-muted"
            >
              <MessageCircle className="size-4" aria-hidden="true" /> Telegram agent
            </a>
            <a
              href="#how"
              className="inline-flex h-11 items-center rounded-full border border-border bg-card px-5 text-[15px] font-medium transition-colors hover:bg-muted"
            >
              How it works
            </a>
          </div>
        </div>
        <Preview />
      </section>

      <section id="how" className="border-t border-border/70 bg-card/50">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="max-w-md text-2xl font-semibold tracking-[-0.02em]">Help that can&apos;t be redirected</h2>
          <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
            {steps.map((s) => (
              <li key={s.n} className="border-t border-ink pt-4">
                <p className="font-mono text-xs text-muted-foreground">{s.n}</p>
                <h3 className="mt-3 font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </main>
  );
}
