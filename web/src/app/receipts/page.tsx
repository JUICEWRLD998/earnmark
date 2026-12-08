"use client";

import Link from "next/link";
import { naira, tusd8 } from "@earnmark/shared";
import { useDemo } from "@/lib/demo";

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

      {state.receipts.length === 0 ? (
        <div className="card empty">
          No bill paid yet. <Link href="/biller">Open bills</Link>
        </div>
      ) : (
        <section className="stack">
          {state.receipts.map((r) => (
            <article className="card" key={r.ref}>
              <span className="status-pill good">Paid · sample</span>
              <p className="receipt-amount">{naira(r.units)}</p>
              <p className="fine">
                demo rate · {tusd8(r.units)}
              </p>
              <dl className="kv" style={{ marginTop: 14 }}>
                <dt>To</dt>
                <dd>{r.biller}</dd>
                <dt>Bill</dt>
                <dd>{r.ref}</dd>
                <dt>Pot before</dt>
                <dd>{naira(r.before)} (demo rate)</dd>
                <dt>Pot after</dt>
                <dd>{naira(r.after)} (demo rate)</dd>
              </dl>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
