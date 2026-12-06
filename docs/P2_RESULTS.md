# P2 core contract results (2026-12-06)

| Check | Result |
|---|---|
| `forge test --no-match-path 'test/fork/*'` | 82 unit tests pass (deposit 11, mandate 11, pay 28, approval 17, withdraw 7, ERC-8004 8) |
| Invariants (256 runs, 12,800 calls, depth 50) | pass: balance equals pots, money conservation, a bill pays once, only the verified biller is paid, no payment after revoke |
| Fork test against real tUSD8 bytecode (Aevum fork) | pass: domain separator, full journey (deposit, grant, `NotAVerifiedBiller` revert, bill paid, revoke refuses next bill) |
| Shanghai build (`solc 0.8.24`, `evm_version = shanghai`) | compiles |
| Deployed to live Aevum | pending test tokens |
