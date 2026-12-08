"use client";

import { PER_BILL_CAP, categoryLabel, naira, refusalText, txUrl } from "@earnmark/shared";
import { Status, useDemo } from "@/lib/demo";

export default function Approvals() {
  const { state, wallet, busy, grant, revoke, approve, reject } = useDemo();
  const locked = !wallet || !!busy || !state;
  const status = state?.mandate.status;

  return (
    <main className="shell">
      <section className="page-head">
        <div>
          <p className="eyebrow">Permissions</p>
          <h1>Who can pay</h1>
        </div>
      </section>

      <Status />

      <section className="card">
        <h2>Emeka&apos;s family agent</h2>
        <p className="sub">
          Health and School only. Up to {naira(state?.mandate.perBillCap ?? PER_BILL_CAP)} (demo rate) per bill, for 30 days.
        </p>
        {status === "active" ? (
          <button type="button" className="btn warn" onClick={revoke} disabled={locked}>
            Revoke agent
          </button>
        ) : (
          <>
            {status === "revoked" && <p className="sub">Revoked. {refusalText.MandateRevokedError}</p>}
            {status === "expired" && <p className="sub">The permission has expired.</p>}
            <button type="button" className="btn" onClick={grant} disabled={locked}>
              Sign and allow
            </button>
          </>
        )}
      </section>

      {state?.pending.map((p) => (
        <section className="card" key={p.billId}>
          <h2>Waiting for you: {p.ref ?? "bill"}</h2>
          <p className="sub">
            {naira(p.units)} (demo rate) from {categoryLabel[p.category]}. A verified biller signed it, but it is outside the
            agent&apos;s limit.
          </p>
          <div className="row">
            <button type="button" className="btn small" onClick={() => approve(p.billId)} disabled={locked}>
              Approve and pay
            </button>
            <button type="button" className="btn secondary small" onClick={() => reject(p.billId)} disabled={locked}>
              Reject
            </button>
          </div>
        </section>
      ))}

      {state?.refusals.map((r) => (
        <section className="notice bad" key={r.hash}>
          <strong>
            Refused: {r.address.slice(0, 6)}…{r.address.slice(-4)}
          </strong>
          <span>{(refusalText as Record<string, string>)[r.reason] ?? r.reason} Nothing left your pots.</span>
          <a href={txUrl(r.hash)} target="_blank" rel="noreferrer">
            See the refused transaction
          </a>
        </section>
      ))}
    </main>
  );
}
