# Earnmark

Diaspora money that only the school or hospital can receive; scammers can't redirect it.

Built for the Aevum Builder Challenge #1 (QDay). All settlement runs on Aevum testnet (chain 44005).

Status: work in progress. The contracts are live on Aevum testnet ([addresses](docs/ADDRESSES.md), [live run](docs/P2_RESULTS.md)). The agent service, Telegram bot and web app read and write the same contracts; `pnpm demo:run` plays the whole journey on testnet (copy `agents/.env.example` to `agents/.env` first). Nothing is hosted yet. From one run on 2026-12-08: [x402 bill fee](https://explorer-test.qday.info/tx/0x931c55450992504bf48aedaf20178bc9bab9b8cfb8cf6a2b322e8d4d307d4cc7), [payment to the hospital](https://explorer-test.qday.info/tx/0x6ed17aca84a1529c78bfb1bd2ad68a9d80c3e3b5cc126790927d11c234634cda), [stranger refused](https://explorer-test.qday.info/tx/0xb09f6dbad937449a124bee574820cbb4e98bf858ad2e68bb3900f22067b5bfc9). Build plan: [docs/PLAN.md](docs/PLAN.md).

## Run it

Needs Node 22, pnpm and Foundry.

```bash
git submodule update --init --recursive
pnpm install
pnpm dev                      # web app on http://localhost:3000
cp agents/.env.example agents/.env   # add TELEGRAM_BOT_TOKEN
pnpm agents                   # health check on http://localhost:8787/health, plus the bot
make check                    # contract build and tests, typecheck, web build
```

Starting point: a fork of [qday-io/aevum-starter-kit](https://github.com/qday-io/aevum-starter-kit) (MIT, PQA Labs); see [NOTICE.md](NOTICE.md). The original kit README is kept at [docs/STARTER_KIT_README.md](docs/STARTER_KIT_README.md).

License: MIT.
