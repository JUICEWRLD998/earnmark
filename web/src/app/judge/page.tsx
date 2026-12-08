import type { Metadata } from "next";
import { addressUrl, addresses, liveProof, txUrl } from "@earnmark/shared";

export const metadata: Metadata = { title: "Proof on chain" };

export default function Judge() {
  return (
    <main className="shell">
      <section className="page-head">
        <div>
          <p className="eyebrow">Aevum testnet · no wallet needed</p>
          <h1>Proof on chain</h1>
          <p className="lede">
            Real transactions from 2026-12-08 against{" "}
            <a href={addressUrl(addresses.earmark)} target="_blank" rel="noreferrer">
              the Earnmark contract
            </a>
            . The refused ones are mined with status 0.
          </p>
        </div>
      </section>

      <section className="card flush">
        {liveProof.map((p) => (
          <div className="check" key={p.hash}>
            <div className="check-body">
              <div className="check-top">
                <span className="check-title">{p.title}</span>
                <span className={`check-value ${p.refused ? "bad" : ""}`}>{p.refused ? "refused" : "success"}</span>
              </div>
              <p className="check-detail">
                <a className="mono" href={txUrl(p.hash)} target="_blank" rel="noreferrer">
                  {p.hash.slice(0, 18)}…
                </a>
              </p>
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
