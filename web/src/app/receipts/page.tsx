"use client";

import Link from "next/link";
import { billers, categoryLabel, naira, tusd8, txUrl } from "@earnmark/shared";
import { Status, useDemo } from "@/lib/demo";

const billerName = (wallet: string) =>
  Object.values(billers).find((b) => b.wallet.toLowerCase() === wallet.toLowerCase())?.name ?? wallet;

export default function Receipts() {
  const { state } = useDemo();

  return (
    <main className="shell">
      <section className="page-head">
        <div>
          <p className="eyebrow">Ngozi</p>
          <h1>Receipts</h1>
        </div>
      </section>

      <Status />

      {state && state.receipts.length === 0 && (
        <div className="card empty">
          No bill paid yet. <Link href="/biller">Open bills</Link>
        </div>
      )}

      <section className="stack">
        {state?.receipts.map((r) => (
          <article className="card" key={r.billId}>
            <span className="status-pill good">Paid</span>
            <p className="receipt-amount">{naira(r.units)}</p>
            <p className="fine">demo rate · {tusd8(r.units)}</p>
            <dl className="kv" style={{ marginTop: 14 }}>
              <dt>To</dt>
              <dd>{billerName(r.biller)} (demo biller)</dd>
              <dt>Bill</dt>
              <dd>{r.ref ?? `${r.billId.slice(0, 10)}…`}</dd>
              <dt>{categoryLabel[r.category]} pot</dt>
              <dd>
                {naira(r.before)} to {naira(r.after)} (demo rate)
              </dd>
              <dt>Biller signature</dt>
              <dd className="mono">
                {r.billerSignature.slice(0, 14)}…{r.billerSignature.slice(-6)}
              </dd>
              <dt>Proof</dt>
              <dd>
                <a href={txUrl(r.hash)} target="_blank" rel="noreferrer">
                  See on the explorer
                </a>
              </dd>
            </dl>
          </article>
        ))}
      </section>
    </main>
  );
}
