"use client";

import Link from "next/link";
import { useState } from "react";
import { addressUrl, billers, naira, refusalText, tusd8 } from "@earnmark/shared";
import { bills, useDemo } from "@/lib/demo";

export default function Biller() {
  const { state, pay } = useDemo();
  const [result, setResult] = useState<{ ref: string; error: keyof typeof refusalText | null } | null>(null);

  return (
    <main className="shell">
      <section className="page-head">
        <div>
          <p className="eyebrow">The biller&apos;s side</p>
          <h1>Open bills</h1>
          <p className="lede">Each biller signs its own bills. Both are demo billers, verified on Aevum testnet.</p>
        </div>
      </section>

      <section className="grid-2">
        {bills.map((b) => {
          const biller = billers[b.biller];
          const paid = state.receipts.some((r) => r.ref === b.ref);
          return (
            <article className="card" key={b.ref}>
              <h2>{biller.name}</h2>
              <p className="sub">
                Demo biller · <a href={addressUrl(biller.wallet)} target="_blank" rel="noreferrer">verified wallet</a>
              </p>
              <p className="total">{naira(b.units)}</p>
              <p className="fine">
                demo rate · {tusd8(b.units)}
              </p>
              <p style={{ margin: "10px 0 16px" }}>
                {b.ref} · {b.item}
              </p>
              <button type="button" className="btn block" disabled={paid} onClick={() => setResult({ ref: b.ref, error: pay(b) })}>
                {paid ? "Paid" : "Pay as Emeka"}
              </button>
              {result?.ref === b.ref && result.error && (
                <div className="notice bad" role="alert" style={{ marginTop: 12 }}>
                  <span>{refusalText[result.error]}</span>
                </div>
              )}
              {result?.ref === b.ref && !result.error && (
                <div className="notice good" role="status" style={{ marginTop: 12 }}>
                  <span>
                    Paid. <Link href="/receipts">See the receipt</Link>
                  </span>
                </div>
              )}
            </article>
          );
        })}
      </section>
    </main>
  );
}
