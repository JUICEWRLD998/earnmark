# P0 risk spike results

Local fork of Aevum testnet (anvil, chain id 440050, Shanghai, real tUSD8 bytecode). Date: 2026-12-06.
Live Aevum (44005) runs are pending test tokens (faucets empty or gated, see PLAN.md D11).

| Check | Result on fork |
|---|---|
| (b) Gasless deposit: sender with 0 tQDAY signs EIP-3009 `receiveWithAuthorization`, relayer submits | pass, sender tQDAY unchanged |
| (a) Biller-signed EIP-712 bill paid by the agent from the pot | pass, biller received 0.53125 tUSD8 |
| (f) Reverting call (`NotAVerifiedBiller`, selector `0xe4e0f45a`) sent with an explicit gas limit is mined with status 0 | pass |
| Replay of a paid bill reverts (`BillAlreadyPaid`) | pass |
| (c) x402-style settle: agent signs `transferWithAuthorization` 0.01 tUSD8 to the biller, facilitator submits | pass |
| (d) OpenRouter vision reads 3 synthetic bill images | pending (needs API key) |
| (e) Live faucet totals | Discord faucet empty; web faucet asks for mainnet funds; Aevum faucet contract balance is 0 tQDAY |
| (g) Kernel smart account | skipped (stretch) |

Reads: tUSD8 `0x456569838f1d43009A91ebA4263147Afd7233483`, gas price 1 gwei.
