# Earnmark

Diaspora money that only the school or hospital can receive; scammers can't redirect it.

Built for the Aevum Builder Challenge #1 (QDay). All settlement runs on Aevum testnet (chain 44005).

Status: work in progress. The contracts are live on Aevum testnet ([addresses](docs/ADDRESSES.md), [live run](docs/P2_RESULTS.md)). The web app and the Telegram bot are a preview on sample data and are not connected to the chain yet. Build plan: [docs/PLAN.md](docs/PLAN.md).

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
