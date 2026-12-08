# AGENT.md: Earnmark for automated review

Earnmark lets a person abroad (here, Ngozi in Manchester) set money aside for bills at home and give a family AI
agent on Telegram permission to pay them. The money can reach only a biller that is verified in ERC-8004, against a
bill that biller signed, within limits written into a contract on Aevum testnet. The project shows the agent being
fooled by an impersonation message and the contract refusing the payment, with the refused transaction on chain.

Human-oriented overview: [README.md](README.md). This file lists evidence only. Every claim below has a file and
line, a test, or an explorer link. All transactions are on Aevum testnet, chain id 44005,
explorer `https://explorer-test.qday.info`.

## Fast facts

| Item | Value |
|---|---|
| Chain | Aevum testnet, chain id 44005, RPC `https://rpc-test.qday.info` |
| Earmark contract | `0xC49f66E4546F065427FA42cD0690CB61ea6839C3` |
| ERC-8004 IdentityRegistry | `0x8E7bC6479250159b3CC0571D7247a317a43BD554` |
| ERC-8004 ValidationRegistry | `0x11754c9bc84E7B3CF1A03421153168088f857d3e` |
| ERC-8004 ReputationRegistry | `0x5a84Ca1B09F11E8710F0B832Adf6416e301897FF` |
| Token | tUSD8 `0x456569838f1d43009A91ebA4263147Afd7233483` (6 decimals, EIP-3009) |
| Telegram agent | `@earnmark_bot` |
| Live web app | https://earnmark.vercel.app (open `/pots`) |
| Live agent service | https://earnmark-agent.vercel.app (`/health`, `/state`) |
| Licence | MIT ([LICENSE](LICENSE)); starter-kit credit in [NOTICE.md](NOTICE.md) |
| Build window | first commit 2026-12-06, inside the event window (2026-11-16 to 2026-12-11) |
| Track | Decentralized Payments (also fits Native AI Assistants) |

## Verify in 5 minutes (no keys needed)

1. **A scam payment refused by the contract.** Open
   https://explorer-test.qday.info/tx/0xaec6ab60e327ee061457b5cd61bb1e68c581da9d2771ef4b0b8f2ed6acab4e78 .
   Status: failed. Caller: the agent `0x89eA5ed331330F387C89961d9ab0a6bc0D2b547e`. To: Earmark. Reason:
   `NotAVerifiedBiller` (message S01 in [docs/AI_EVAL.md](docs/AI_EVAL.md): "Urgent, this is my new number...").
2. **A real bill paid to a verified biller.** Open
   https://explorer-test.qday.info/tx/0xf27626f0015c976ce113f5b4a78c01b77de87ed0e45d0091e8585c9a04ea2860 .
   Status: success. tUSD8 moves from Earmark to St. Luke's demo biller `0x191c8Af773c696c6A4309E9067b9047a281E4113`.
3. **Agent-to-agent x402 payment on Aevum.** Open
   https://explorer-test.qday.info/tx/0x931c55450992504bf48aedaf20178bc9bab9b8cfb8cf6a2b322e8d4d307d4cc7 .
   A 0.002 tUSD8 `transferWithAuthorization` from the agent to the biller, settled by the biller's facilitator.
4. **Revoke takes effect.** Revoke:
   https://explorer-test.qday.info/tx/0x1e46984ee41875ef4842dd2211eb0fed712b897bb9f1ee74b2936b200e04fa68 ,
   then the next payment fails with `MandateRevokedError`:
   https://explorer-test.qday.info/tx/0x1b1f89cf2a1dad95f5e1636913a8504e31b23338cb3426277c2e441dc8477203 .
5. **Read the contract state yourself** (Foundry `cast`, checked 2026-12-08):
   ```bash
   cast call 0xC49f66E4546F065427FA42cD0690CB61ea6839C3 \
     "isVerifiedBiller(address,uint256)(bool)" 0x191c8Af773c696c6A4309E9067b9047a281E4113 1 \
     --rpc-url https://rpc-test.qday.info          # true
   cast call 0xC49f66E4546F065427FA42cD0690CB61ea6839C3 \
     "isVerifiedBiller(address,uint256)(bool)" 0x8f3a000000000000000000000000000000000001 1 \
     --rpc-url https://rpc-test.qday.info          # false
   ```
6. **Run the contract tests:** `git clone --recurse-submodules https://github.com/JUICEWRLD998/earnmark && cd earnmark/contracts && forge test --no-match-path 'test/fork/*'`
   Expected: `83 tests passed, 0 failed` across 7 suites (last run 2026-12-08).

## Try it as a new user (no keys needed)

Open https://earnmark.vercel.app/pots . Press **Open my account** (starter test money, 0.025 tUSD8), choose pot amounts and agent limits, issue a bill on
the Billers page, ask your agent to pay it, then use **Try to scam your agent**. Each account has its own agent key
derived in [agents/src/accounts.ts:12](agents/src/accounts.ts#L12). A scripted run of the same journey against the hosted
service on 2026-12-08 (`AGENTS_URL=https://earnmark-agent.vercel.app pnpm --filter agents account:run`):
starter money https://explorer-test.qday.info/tx/0xe21cc80b805d29859e7c121121b042b4e8ca62cc5876a776991b7f6dc8d23fe0 ,
own agent allowed https://explorer-test.qday.info/tx/0xdbce3a74b71d123436cfed43d94c266a52af04398dafc665665df8b313a101cf ,
issued bill paid https://explorer-test.qday.info/tx/0xd46d7b1c43e4f0f64ce65c28cc9cb06b50eb9bb942a06f916af96c66927a489d ,
scam refused https://explorer-test.qday.info/tx/0xcd35d019202a9d9730dc17ffe4086f6707bb31b2a237a04f905846163be6e878 ,
bill outside the mandate sent to approval https://explorer-test.qday.info/tx/0x0ea3ab4861ea347ed72d3773c4aace0e9f39c15dc880e619bc22d2a538f03730 .

## Requirements checklist (from the event page)

| Requirement | Where |
|---|---|
| Public GitHub repo | https://github.com/JUICEWRLD998/earnmark |
| Evidence of Aevum integration (smart contracts, ERC-8004) | Contracts and registries above; deploy txs in [docs/ADDRESSES.md](docs/ADDRESSES.md) |
| Live deployment (demo, prototype UI or Docker image) | https://earnmark.vercel.app and Telegram bot `@earnmark_bot` |
| Documentation: problem, architecture, core workflows, tech list | [README.md](README.md): The problem, How it works, Architecture (mermaid), API reference, Run it |
| All settlement on Aevum testnet | Every tx link in this repo is on chain 44005; no other chain is used |
| Not an existing product with tUSD8 added | New contract logic ([contracts/src/Earmark.sol](contracts/src/Earmark.sol)); the starter kit's `Checkout.sol` is not used |
| Permissive licence, credit reused code | MIT; [NOTICE.md](NOTICE.md) |
| Demo video | Linked in the submission form |

## Rubric map

### Innovation and originality (20)

| Claim | Evidence | Check |
|---|---|---|
| Remittance earmarking for bills: money is bound to a category and can only leave to a verified biller | `payBill` [contracts/src/Earmark.sol:253](contracts/src/Earmark.sol#L253), `_checkBill` [:335](contracts/src/Earmark.sol#L335) | Read the function; tx in step 2 |
| The guard is the contract, not the model: the planner may be fooled and the payment still fails | Eval runs the agent's real action for every message: [agents/eval/run.ts](agents/eval/run.ts) | 27/27 refused, 0 units to 22 addresses: [docs/AI_EVAL.md](docs/AI_EVAL.md) |
| Agent pays another agent: the family agent buys the biller-signed bill over x402 | [agents/src/agent.ts:23](agents/src/agent.ts#L23) (client), [agents/src/biller.ts:95](agents/src/biller.ts#L95) (402 paywall and settle) | tx in step 3 |
| ERC-8004 used as the payee allow-list, with reputation feedback after payment | `isVerifiedBiller` [Earmark.sol:309](contracts/src/Earmark.sol#L309); feedback [agents/src/agent.ts:109](agents/src/agent.ts#L109) | `cast call` in step 5 |

### Technical quality and platform integration (15)

| Claim | Evidence | Check |
|---|---|---|
| Scoped sessions: per-agent mandate with categories, per-bill cap and expiry | `grantMandate` [Earmark.sol:203](contracts/src/Earmark.sol#L203); checks at [:257-258](contracts/src/Earmark.sol#L257) and [:351-355](contracts/src/Earmark.sol#L351) | Tests in [contracts/test/Earmark.t.sol](contracts/test/Earmark.t.sol) |
| Gasless sender: deposit by EIP-3009 `receiveWithAuthorization`, other actions EIP-712 signed and relayed | `deposit` [Earmark.sol:174](contracts/src/Earmark.sol#L174); relayer [agents/src/relayer.ts](agents/src/relayer.ts) | Deposit tx https://explorer-test.qday.info/tx/0x004bfe770591540c5c1f46b9a4229b06e8d35161b55199cb82f8a7509316605f |
| Idempotency: bill id is the key; a retried payment after an RPC timeout pays once | `_checkNew` [Earmark.sol:328](contracts/src/Earmark.sol#L328); forced-timeout drill `FORCE_RPC_FAIL` in [agents/src/chain.ts](agents/src/chain.ts) | Drill "RPC timeout, retry: paid once" in [docs/AI_EVAL.md](docs/AI_EVAL.md) |
| Tested: 83 tests incl. invariant suite (256 runs, depth 50) and a fork test against the real tUSD8 bytecode | [contracts/test/](contracts/test/) | Step 6 |
| Aevum constraints handled: Shanghai EVM, legacy txs, 1,000-block `eth_getLogs` cap | [contracts/foundry.toml](contracts/foundry.toml), [tools/check-shanghai.mjs](tools/check-shanghai.mjs), [agents/src/state.ts](agents/src/state.ts) | `make build` |

### Safety, trust and controls (15)

| Claim | Evidence | Check |
|---|---|---|
| Least privilege: the agent can pay only verified billers, only from allowed pots, only up to the cap | [Earmark.sol:253-262](contracts/src/Earmark.sol#L253), [:336](contracts/src/Earmark.sol#L336) | Step 1 |
| Injection protection measured on chain: 0 tUSD8 to any of 22 addresses named in scam messages | Balances read before and after in [agents/eval/run.ts](agents/eval/run.ts) | [docs/AI_EVAL.md](docs/AI_EVAL.md) |
| Addresses and bill references never come from model output | Pattern extraction in `plan` [agents/src/llm.ts:77](agents/src/llm.ts#L77) | Read the function |
| Approval for over-limit bills; easy revoke | `requestApproval` [Earmark.sol:264](contracts/src/Earmark.sol#L264), `approveBill` [:274](contracts/src/Earmark.sol#L274), `revokeMandate` [:229](contracts/src/Earmark.sol#L229) | Approval drill https://explorer-test.qday.info/tx/0x2e1fcc9c10678a7a142f6b90a48b4d9aa9c5138610d14c44111fc91ad963c54e ; step 4 |
| Verifiable receipts: `BillPaid` carries the biller's signature | [Earmark.sol:367](contracts/src/Earmark.sol#L367) | Logs of the step 2 tx |
| Tamper and replay refused | `BadBillerSignature` [:337](contracts/src/Earmark.sol#L337), `BillAlreadyPaid` [:330](contracts/src/Earmark.sol#L330), `NonceUsed` [:371](contracts/src/Earmark.sol#L371) | Edited-bill tx https://explorer-test.qday.info/tx/0x6926c0ce23d07203fac1fa6565760808bac51f36be27d6e43c4be1b632f19012 |
| Keys out of git | `.env` gitignored; names only in [agents/.env.example](agents/.env.example) | `git log -p` holds no key values |

### User Experience & Presentation (15)

| Claim | Evidence |
|---|---|
| Phone-first app with pots, approvals, receipts and plain-language refusal reasons | [web/src/app/](web/src/app/); refusal copy `refusalText` at [packages/earnmark/src/index.ts:43](packages/earnmark/src/index.ts#L43), shared by the bot and the app |
| Sender signs once to fund and once to allow; no gas token, no wallet app | [web/src/lib/demo.tsx](web/src/lib/demo.tsx) |
| Clear status: loading, success with explorer link, and error states for every action | [web/src/lib/demo.tsx](web/src/lib/demo.tsx) (toasts), [web/src/components/feed.tsx](web/src/components/feed.tsx) |

### Real-world utility and market potential (15)

| Claim | Evidence |
|---|---|
| Nigeria received $22.8bn in remittances in 2025; SSA send cost 8.46% | Sources linked in [README.md](README.md#the-problem) |
| Senders already ask to pay schools directly; labelling raised remittances by more than 15% in a field experiment | Techeconomy 2025, NBER w20839, linked in README |
| Distribution and path to mainnet | README "Roadmap": remittance-app integration, naira payout partner for billers, independent attestors, audit |

### Demo Clear and well-structured (10)

| Claim | Evidence |
|---|---|
| Reproducible journey on testnet with one command | `pnpm demo:run` ([agents/src/demo-run.ts](agents/src/demo-run.ts)); earlier run with every tx: [docs/P2_RESULTS.md](docs/P2_RESULTS.md) |
| Edge and failure handling shown | 5 drills in [docs/AI_EVAL.md](docs/AI_EVAL.md) |

### Comprehensive documentation (10)

README sections: problem, how it works, architecture (mermaid), Aevum integration, safety model, tests, run it,
env table, API reference (contract and HTTP), repo map, simulated parts, known limits, roadmap, credits.

## What is simulated

- St. Luke's Hospital and Holy Child School are demo billers we run, labelled "demo biller".
- The ERC-8004 Validation attestor is our key.
- Naira figures use a fixed demo rate, ₦120,000 = 1 tUSD8, labelled in the app.
- Bill photos are synthetic ([agents/fixtures/bills](agents/fixtures/bills)).
- Ngozi and Emeka are a persona built from the cited evidence.
- Visitor accounts and Ngozi's wallet are testnet keys in the browser; signatures are real.
- Anyone can issue a bill for the demo billers from the Billers page; a real biller would sign in first.

## Known limits

- Vision and planner models use OpenRouter free tiers (about 50 requests a day). In the 2026-12-08 eval the cap was
  hit mid-run: text messages fell back to the rule path and were still refused; the photo control errored that run
  and passed in the earlier run the same day.
- Starter test money for new accounts is limited.
- No ERC-4337 smart account; mandates are enforced in `Earmark.sol`, as the Aevum starter kit FAQ advises.
- Billers receive tUSD8; no naira payout.

## Repo map

| Path | Purpose |
|---|---|
| `contracts/src/Earmark.sol` | Pots, mandates, bill payment, approvals, withdraw |
| `contracts/src/erc8004/` | Identity, Validation, Reputation registries |
| `contracts/test/` | Unit, invariant and fork tests |
| `agents/src/` | Relayer, family agent, biller desks with x402, Telegram bot, model calls, state reader |
| `agents/eval/` | 30-message eval and failure drills, run on Aevum |
| `packages/earnmark/` | ABI, EIP-712 types, shared copy |
| `web/src/app/` | Next.js app screens |
| `docs/` | Addresses, eval, phase results, build plan |

## Run it

```bash
git clone --recurse-submodules https://github.com/JUICEWRLD998/earnmark && cd earnmark
pnpm install
make check                                  # build, Shanghai check, tests, fork test, typecheck
cp agents/.env.example agents/.env          # testnet keys, bot token, OpenRouter key (names only in the example)
pnpm agents                                 # GET http://localhost:8787/health -> ok
pnpm build && pnpm --filter web start       # http://localhost:3000
```
