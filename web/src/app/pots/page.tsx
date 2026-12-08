"use client";

import Link from "next/link";
import { categoryLabel, naira, startingPots, tusd8, type Category } from "@earnmark/shared";
import { useDemo } from "@/lib/demo";

export default function Pots() {
  const { state, fund, reset } = useDemo();
  const shown = state.funded ? state.pots : startingPots;
  const categories = Object.keys(startingPots) as Category[];
  const total = categories.reduce((sum, c) => sum + shown[c], 0);

  return (
    <main className="shell">
      <section className="page-head">
        <div>
          <p className="eyebrow">Ngozi · demo wallet</p>
          <h1>{state.funded ? "Your pots" : "Set money aside"}</h1>
          <p className="lede">
            {naira(total)} (demo rate) · {tusd8(total)}
          </p>
        </div>
      </section>

      <section className="card flush">
        {categories.map((c) => (
          <div className="check" key={c}>
            <div className="check-body">
              <div className="check-top">
                <span className="check-title">{categoryLabel[c]}</span>
                <span className="check-value">{naira(shown[c])} (demo rate)</span>
              </div>
              <p className="check-detail">{tusd8(shown[c])}</p>
            </div>
          </div>
        ))}
      </section>

      {state.funded ? (
        <div className="row">
          <Link href="/approvals" className="btn big">
            Choose who can pay
          </Link>
          <button type="button" className="btn ghost big" onClick={reset}>
            Start again
          </button>
        </div>
      ) : (
        <button type="button" className="btn big block" onClick={fund}>
          Sign once and fund the pots
        </button>
      )}
    </main>
  );
}
