"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { PER_BILL_CAP, billers, demoBills, startingPots, type Category, type DemoBill } from "@earnmark/shared";

/** P1 stub: the journey runs on sample data in the browser. The chain is wired in P3. */
export interface DemoState {
  funded: boolean;
  pots: Record<Category, number>;
  mandate: "none" | "active" | "revoked";
  /** The "new number" asking for money to an unknown address. */
  request: "none" | "open" | "rejected";
  receipts: { ref: string; biller: string; units: number; before: number; after: number }[];
}

const empty: DemoState = {
  funded: false,
  pots: { SCHOOL: 0, HEALTH: 0, CASH: 0 },
  mandate: "none",
  request: "none",
  receipts: [],
};

interface Demo {
  state: DemoState;
  fund: () => void;
  grant: () => void;
  revoke: () => void;
  strangerAsks: () => void;
  reject: () => void;
  /** Returns the refusal name, or null when the bill was paid. */
  pay: (bill: DemoBill) => "MandateRevokedError" | "BillAlreadyPaid" | "OverPerBillCap" | "InsufficientPot" | null;
  reset: () => void;
}

const KEY = "earnmark:p1";
const Context = createContext<Demo | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DemoState>(empty);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) setState({ ...empty, ...JSON.parse(saved) });
    } catch {
      // Storage blocked or stale: start clean.
    }
  }, []);

  const update = (next: DemoState) => {
    setState(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Not remembering is fine.
    }
  };

  const demo: Demo = {
    state,
    fund: () => update({ ...state, funded: true, pots: { ...startingPots } }),
    grant: () => update({ ...state, mandate: "active" }),
    revoke: () => update({ ...state, mandate: "revoked" }),
    strangerAsks: () => update({ ...state, request: "open" }),
    reject: () => update({ ...state, request: "rejected" }),
    pay: (bill) => {
      if (state.mandate !== "active") return "MandateRevokedError";
      if (state.receipts.some((r) => r.ref === bill.ref)) return "BillAlreadyPaid";
      if (bill.units > PER_BILL_CAP) return "OverPerBillCap";
      const before = state.pots[bill.category];
      if (bill.units > before) return "InsufficientPot";
      const after = before - bill.units;
      update({
        ...state,
        pots: { ...state.pots, [bill.category]: after },
        receipts: [{ ref: bill.ref, biller: billers[bill.biller].name, units: bill.units, before, after }, ...state.receipts],
      });
      return null;
    },
    reset: () => update(empty),
  };

  return <Context.Provider value={demo}>{children}</Context.Provider>;
}

export function useDemo(): Demo {
  const demo = useContext(Context);
  if (!demo) throw new Error("useDemo must be used inside <DemoProvider>");
  return demo;
}

export const bills = demoBills;
