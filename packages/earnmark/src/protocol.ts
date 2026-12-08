/** Typed data and hashing that must match Earmark.sol. Used by the web app and the agent service. */
import { encodePacked, keccak256, stringToHex, type Address, type Hex } from "viem";
import { addresses, type Category } from "./index";

export * from "./abi";

export const CHAIN_ID = 44005;

export const categoryId = (c: Category): Hex => stringToHex(c, { size: 32 });

export const earmarkDomain = {
  name: "Earmark",
  version: "1",
  chainId: CHAIN_ID,
  verifyingContract: addresses.earmark,
} as const;

export const tokenDomain = { name: "tUSD8", version: "2", chainId: CHAIN_ID, verifyingContract: addresses.tusd8 } as const;

const authorization = [
  { name: "from", type: "address" },
  { name: "to", type: "address" },
  { name: "value", type: "uint256" },
  { name: "validAfter", type: "uint256" },
  { name: "validBefore", type: "uint256" },
  { name: "nonce", type: "bytes32" },
] as const;

export const receiveTypes = { ReceiveWithAuthorization: authorization } as const;
export const transferTypes = { TransferWithAuthorization: authorization } as const;

export const billTypes = {
  Bill: [
    { name: "billId", type: "bytes32" },
    { name: "biller", type: "address" },
    { name: "billerAgentId", type: "uint256" },
    { name: "payer", type: "address" },
    { name: "category", type: "bytes32" },
    { name: "amount", type: "uint256" },
    { name: "refHash", type: "bytes32" },
    { name: "expiry", type: "uint64" },
  ],
} as const;

export const grantTypes = {
  GrantMandate: [
    { name: "sender", type: "address" },
    { name: "agent", type: "address" },
    { name: "categoriesHash", type: "bytes32" },
    { name: "perBillCap", type: "uint256" },
    { name: "expiry", type: "uint64" },
    { name: "nonce", type: "uint256" },
  ],
} as const;

export const revokeTypes = {
  RevokeMandate: [
    { name: "sender", type: "address" },
    { name: "agent", type: "address" },
    { name: "nonce", type: "uint256" },
  ],
} as const;

const billDecision = [
  { name: "sender", type: "address" },
  { name: "billId", type: "bytes32" },
  { name: "nonce", type: "uint256" },
] as const;
export const approveTypes = { ApproveBill: billDecision } as const;
export const rejectTypes = { RejectBill: billDecision } as const;

export const withdrawTypes = {
  Withdraw: [
    { name: "sender", type: "address" },
    { name: "category", type: "bytes32" },
    { name: "amount", type: "uint256" },
    { name: "nonce", type: "uint256" },
  ],
} as const;

export const categoriesHash = (categories: Hex[]) => keccak256(encodePacked(["bytes32[]"], [categories]));

export interface Bill {
  billId: Hex;
  biller: Address;
  billerAgentId: bigint;
  payer: Address;
  category: Hex;
  amount: bigint;
  refHash: Hex;
  expiry: bigint;
}
