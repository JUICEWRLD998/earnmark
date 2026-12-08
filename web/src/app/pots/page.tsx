"use client";

import Link from "next/link";
import { categoryLabel, naira, startingPots, tusd8, type Category } from "@earnmark/shared";
import { Status, useDemo } from "@/lib/demo";

export default function Pots() {
  const { state, wallet, busy, fund } = useDemo();
  const categories = Object.keys(startingPots) as Category[];
  const total = state ? categories.reduce((sum, c) => sum + state.pots[c], 0) : 0;
  const needed = categories.reduce((sum, c) => sum + startingPots[c], 0);

  return (
    <main className="shell">
      <section className="page-head">
        <div>
          <p className="eyebrow">Ngozi · demo wallet</p>
          <h1>{total > 0 ? "Your pots" : "Set money aside"}</h1>
          {state && (
            <p className="lede">
              {naira(total)} (demo rate) · {tusd8(total)} set aside · {tusd8(state.walletUnits)} in wallet
            </p>
          )}
        </div>
      </section>

      <Status />

      <section className="card flush">
        {categories.map((c) => (
          <div className="check" key={c}>
            <div className="check-body">
              <div className="check-top">
                <span className="check-title">{categoryLabel[c]}</span>
                <span className="check-value">{state ? `${naira(state.pots[c])} (demo rate)` : "…"}</span>
              </div>
              <p className="check-detail">{state ? tusd8(state.pots[c]) : ""}</p>
            </div>
          </div>
        ))}
      </section>

      <div className="row">
        <button type="button" className="btn big" onClick={fund} disabled={!wallet || !!busy || !state || state.walletUnits < needed}>
          Sign once and add {naira(needed)}
        </button>
        <Link href="/approvals" className="btn ghost big">
          Choose who can pay
        </Link>
      </div>
    </main>
  );
}
