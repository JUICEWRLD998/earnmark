# P2 core contract results (2026-12-06)

| Check | Result |
|---|---|
| `forge test --no-match-path 'test/fork/*'` | pass (rerun 2026-12-08: 83 tests including the invariant suite) |
| Invariants (256 runs, 12,800 calls, depth 50) | pass: balance equals pots, money conservation, a bill pays once, only the verified biller is paid, no payment after revoke |
| Fork test against real tUSD8 bytecode (Aevum fork) | pass: domain separator, full journey (deposit, grant, `NotAVerifiedBiller` revert, bill paid, revoke refuses next bill) |
| Shanghai build (`solc 0.8.24`, `evm_version = shanghai`) | compiles |
| Deployed to live Aevum | done 2026-12-08, see [ADDRESSES.md](ADDRESSES.md) |

## Live run on Aevum (2026-12-08)

The two `reverted` rows are intended refusals, mined with status 0.

| Step | Status | Tx |
|---|---|---|
| gas to stlukes | success | [`0x39ebd408…`](https://explorer-test.qday.info/tx/0x39ebd408ee20feb67845dad791925bc1b6d41a37884695dbcfe4a129b1c833c3) |
| register stlukes | success | [`0x9a191b97…`](https://explorer-test.qday.info/tx/0x9a191b9740087ab59fcbd92ce6ca5532419eb40d981a4981daca5ee66925cb22) |
| validation request stlukes | success | [`0x3427538d…`](https://explorer-test.qday.info/tx/0x3427538d8c4ba6bb5bc6c7efc4184838cb0b58a6a28a6180a0824d45cdd9cac6) |
| attest stlukes | success | [`0x258f0967…`](https://explorer-test.qday.info/tx/0x258f0967b3602324d12ade1094d032da8eeb42506d1f47ee197c607035365d5f) |
| gas to holychild | success | [`0xc41f7a5b…`](https://explorer-test.qday.info/tx/0xc41f7a5b36f62a0fdea827fab667d593624cf898b0e546d8cead2ce19e11bbbf) |
| register holychild | success | [`0x5ceebf68…`](https://explorer-test.qday.info/tx/0x5ceebf68890e36e4b57e110fe789514bad40c6279637eca003e0b942aef8df21) |
| validation request holychild | success | [`0x3916e13d…`](https://explorer-test.qday.info/tx/0x3916e13d44de0b38fdcd1d66563f08209301d530c0a3cce530f22c516be34afc) |
| attest holychild | success | [`0x33c0d00e…`](https://explorer-test.qday.info/tx/0x33c0d00e451994d218ca2227f4d04a2180abe7e624cf91879af120e1eee8c132) |
| deposit 0.8 (sender signs) | success | [`0x004bfe77…`](https://explorer-test.qday.info/tx/0x004bfe770591540c5c1f46b9a4229b06e8d35161b55199cb82f8a7509316605f) |
| grant mandate (sender signs) | success | [`0xa31f3e0c…`](https://explorer-test.qday.info/tx/0xa31f3e0ce985c055c075245b400c4c8d5efd54cfd02dc12f9782f6a199f1b29e) |
| payBill verified biller | success | [`0x28aafc52…`](https://explorer-test.qday.info/tx/0x28aafc520d84d508f7ef36c7cff32f29d17be8c14008dc5affa416ef3776d101) |
| payBill stranger: NotAVerifiedBiller | reverted | [`0x27f08108…`](https://explorer-test.qday.info/tx/0x27f081087245f6b370cd88f22cd1ce5e2e41ee355225fdbf8b45525d9f12c5f7) |
| revoke mandate (sender signs) | success | [`0xb281e2c2…`](https://explorer-test.qday.info/tx/0xb281e2c2a75356f692043d1a800feabe3ccb78e8ac1c6f2bfb1ea14b80efb9ee) |
| payBill after revoke: MandateRevokedError | reverted | [`0xbcef0266…`](https://explorer-test.qday.info/tx/0xbcef026675680e7e22b393859ecdaec3ce72dff4c0b5772abe8a3fa425b572c6) |
| withdraw pot 1 | success | [`0xf160b139…`](https://explorer-test.qday.info/tx/0xf160b1394958cda395d4254e666e0d2335b7deaae638fba1a8b38b9f13f554e1) |
| withdraw pot 2 | success | [`0x01ef5e3c…`](https://explorer-test.qday.info/tx/0x01ef5e3c4d7d7b04b4f8ad253d77f7d903d85c8b0a5ea0f872b2697a3ffde300) |
| withdraw pot 3 | success | [`0x98b5af7a…`](https://explorer-test.qday.info/tx/0x98b5af7a39cd6712ccd6b505bf85e8a72993cafae6c444cdb03f749e1295820d) |
| biller returns 0.070833 | success | [`0x92d450f0…`](https://explorer-test.qday.info/tx/0x92d450f0bab60ee1d318dc349081b272705291a291b15ea9c5388b40bbc0bf19) |
