"use client";

import { addressUrl, billers, demoBills, naira, tusd8 } from "@earnmark/shared";
import { useDemo } from "@/lib/demo";

export default function Biller() {
  const { state } = useDemo();

  return (
    <main className="shell">
      <section className="page-head">
        <div>
          <p className="eyebrow">The biller&apos;s side</p>
          <h1>Open bills</h1>
          <p className="lede">
            Each biller signs its own bills and sells the signed copy to the agent for {tusd8(2_000)}. Both are demo billers,
            verified on Aevum testnet.
          </p>
        </div>
      </section>

      <section className="grid-2">
        {demoBills.map((b) => {
          const biller = billers[b.biller];
          const paid = state?.receipts.some((r) => r.ref === b.ref);
          return (
            <article className="card" key={b.ref}>
              <h2>{biller.name}</h2>
              <p className="sub">
                Demo biller ·{" "}
                <a href={addressUrl(biller.wallet)} target="_blank" rel="noreferrer">
                  verified wallet
                </a>
              </p>
              <p className="total">{naira(b.units)}</p>
              <p className="fine">demo rate · {tusd8(b.units)}</p>
              <p style={{ margin: "10px 0 16px" }}>
                {b.ref} · {b.item}
              </p>
              <span className={`status-pill ${paid ? "good" : ""}`}>{paid ? "Paid" : "Open"}</span>
            </article>
          );
        })}
      </section>
    </main>
  );
}
