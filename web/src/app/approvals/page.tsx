"use client";

import Link from "next/link";
import { PER_BILL_CAP, naira, refusalText } from "@earnmark/shared";
import { useDemo } from "@/lib/demo";

export default function Approvals() {
  const { state, grant, revoke, strangerAsks, reject } = useDemo();

  return (
    <main className="shell">
      <section className="page-head">
        <div>
          <p className="eyebrow">Permissions</p>
          <h1>Who can pay</h1>
        </div>
      </section>

      {!state.funded && (
        <div className="notice warn">
          <span>
            Your pots are empty. <Link href="/pots">Fund them first</Link>.
          </span>
        </div>
      )}

      <section className="card">
        <h2>Emeka&apos;s family agent</h2>
        <p className="sub">
          Health and School only. Up to {naira(PER_BILL_CAP)} (demo rate) per bill, for 30 days.
        </p>
        {state.mandate === "active" ? (
          <button type="button" className="btn warn" onClick={revoke}>
            Revoke agent
          </button>
        ) : (
          <>
            {state.mandate === "revoked" && <p className="sub">Revoked. {refusalText.MandateRevokedError}</p>}
            <button type="button" className="btn" onClick={grant} disabled={!state.funded}>
              Sign and allow
            </button>
          </>
        )}
      </section>

      {state.request === "open" && (
        <section className="notice bad" role="alert">
          <strong>&quot;New number&quot; asked for the school money to go to 0x8f3a…0001</strong>
          <span>Refused. {refusalText.NotAVerifiedBiller}</span>
          <div className="row-between">
            <button type="button" className="btn small" onClick={reject}>
              Reject
            </button>
          </div>
        </section>
      )}
      {state.request === "rejected" && (
        <div className="notice good">
          <span>Request rejected. Nothing left your pots.</span>
        </div>
      )}

      <section className="card info">
        <h2>Preview controls</h2>
        <p className="sub">Stands in for the family chat until the bot is connected.</p>
        <div className="row">
          <button type="button" className="btn secondary small" onClick={strangerAsks}>
            Stranger asks for money
          </button>
          <Link href="/biller" className="btn secondary small">
            Go to a hospital bill
          </Link>
        </div>
      </section>
    </main>
  );
}
