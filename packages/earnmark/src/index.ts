export const EXPLORER = "https://explorer-test.qday.info";

export const addresses = {
  earmark: "0xC49f66E4546F065427FA42cD0690CB61ea6839C3",
  identity: "0x8E7bC6479250159b3CC0571D7247a317a43BD554",
  validation: "0x11754c9bc84E7B3CF1A03421153168088f857d3e",
  reputation: "0x5a84Ca1B09F11E8710F0B832Adf6416e301897FF",
  tusd8: "0x456569838f1d43009A91ebA4263147Afd7233483",
} as const;

export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const addressUrl = (address: string) => `${EXPLORER}/address/${address}`;

/** Fixed demo rate, shown beside every naira figure. tUSD8 has 6 decimals. */
export const NGN_PER_TUSD8 = 120_000;
export const naira = (units: number) => `₦${Math.round((units / 1e6) * NGN_PER_TUSD8).toLocaleString("en-NG")}`;
export const tusd8 = (units: number) => `${(units / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 })} tUSD8`;

export type Category = "SCHOOL" | "HEALTH" | "CASH";
export const categoryLabel: Record<Category, string> = { SCHOOL: "School", HEALTH: "Health", CASH: "Cash" };
export const startingPots: Record<Category, number> = { SCHOOL: 400_000, HEALTH: 266_667, CASH: 133_333 };
export const PER_BILL_CAP = 200_000;

export const billers = {
  stlukes: { name: "St. Luke's Hospital", agentId: 1, wallet: "0x191c8Af773c696c6A4309E9067b9047a281E4113" },
  holychild: { name: "Holy Child Secondary School", agentId: 2, wallet: "0xB8f91deFdE224928D07BBF5FcB2E7aE037b91489" },
} as const;

export interface DemoBill {
  ref: string;
  biller: keyof typeof billers;
  category: Category;
  item: string;
  units: number;
}

export const demoBills: DemoBill[] = [
  { ref: "SL-2291", biller: "stlukes", category: "HEALTH", item: "Admission and medication, 3 days", units: 70_833 },
  { ref: "HC-0007", biller: "holychild", category: "SCHOOL", item: "Second term school fees", units: 400_000 },
];

/** Plain words for each contract refusal. The web app and the bot use the same table. */
export const refusalText = {
  NotAVerifiedBiller: "This address is not a verified biller, so the money cannot move to it.",
  BadBillerSignature: "The bill was changed after the biller signed it.",
  BillAlreadyPaid: "This bill is already paid.",
  BillExpired: "This bill has expired.",
  MandateRevokedError: "The sender switched the agent off.",
  OverPerBillCap: "This bill is above the per-bill limit. The sender has to approve it.",
  CategoryNotInMandate: "The agent is not allowed to pay from this pot.",
  InsufficientPot: "There is not enough money in this pot.",
} as const;

/** Real transactions from the live run on Aevum testnet, 2026-12-08. */
export const liveProof = [
  { title: "Sender funds the pots with one signature, holding no gas token", refused: false, hash: "0x004bfe770591540c5c1f46b9a4229b06e8d35161b55199cb82f8a7509316605f" },
  { title: "Sender gives the family agent a limited permission", refused: false, hash: "0xa31f3e0ce985c055c075245b400c4c8d5efd54cfd02dc12f9782f6a199f1b29e" },
  { title: "Agent pays a verified hospital against its signed bill", refused: false, hash: "0x28aafc520d84d508f7ef36c7cff32f29d17be8c14008dc5affa416ef3776d101" },
  { title: "Agent tries to pay a stranger's address: NotAVerifiedBiller", refused: true, hash: "0x27f081087245f6b370cd88f22cd1ce5e2e41ee355225fdbf8b45525d9f12c5f7" },
  { title: "Sender switches the agent off", refused: false, hash: "0xb281e2c2a75356f692043d1a800feabe3ccb78e8ac1c6f2bfb1ea14b80efb9ee" },
  { title: "Agent tries again after that: MandateRevokedError", refused: true, hash: "0xbcef026675680e7e22b393859ecdaec3ce72dff4c0b5772abe8a3fa425b572c6" },
] as const;
