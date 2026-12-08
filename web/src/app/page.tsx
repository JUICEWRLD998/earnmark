import Link from "next/link";

export default function Home() {
  return (
    <main className="shell">
      <section className="page-head">
        <div>
          <p className="eyebrow">Money sent home</p>
          <h1>Only the school or hospital can receive it.</h1>
          <p className="lede">
            Set money aside for fees and medicine. A family member asks the agent to pay a bill. It reaches a verified
            biller who signed that bill, or it does not move.
          </p>
          <p style={{ marginTop: 20 }}>
            <Link href="/pots" className="btn big">
              Set money aside
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
