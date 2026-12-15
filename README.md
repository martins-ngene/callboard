# Callboard

An AI agent that turns crypto price calls into verifiable records.

Send a call to the Callboard Telegram bot in plain words, such as `BONK +40% in 48h` or `SOL above $300 by Friday`. The agent reads it, finds the token and its live price on CoinGecko, and, once you confirm, writes the call to Solana as a memo transaction. It then checks every open call against CoinGecko prices on its own, decides each one as a hit or a miss, replies in the original chat with the result and the data behind it, and writes a second memo with the result. A public web page shows each caller's record and a proof page for every call.

Built for the Long Tail hackathon (CoinGecko API x Superteam), AI Agents track.

[Open Callboard](https://usecallboard.vercel.app) · [@callboardy_bot on Telegram](https://t.me/callboardy_bot) · [API docs](https://callboard-api.fly.dev/docs) · [Demo video](https://youtu.be/lI3Q0CzOxEo)

## Try it live

No setup needed. Everything below runs on Solana devnet with live CoinGecko data.

| What | Where |
|---|---|
| Make a call | [t.me/callboardy_bot](https://t.me/callboardy_bot): send e.g. `SOL +0.5% in 30 minutes`, check the card, tap Confirm |
| Leaderboard and proof pages | [usecallboard.vercel.app](https://usecallboard.vercel.app) |
| API docs (Swagger UI, try every endpoint) | [callboard-api.fly.dev/docs](https://callboard-api.fly.dev/docs) |
| Every receipt the agent has written | [Agent wallet on Solana Explorer](https://explorer.solana.com/address/6d7sGxNc2sF4KjrT1X1PF7CnQyMaiNss7xEepiSDNvQ3?cluster=devnet) |
| Demo video (3 min) | [youtu.be/lI3Q0CzOxEo](https://youtu.be/lI3Q0CzOxEo) |

**In a Telegram group:** add the bot as a group admin (no permissions needed), then use `/call …` or mention `@callboardy_bot`. Telegram's privacy mode hides other messages from bots that aren't admins.

**Calls must be at least 5 minutes long.** The result arrives as a reply to your call within about a minute of the target being hit or the deadline passing.

## In Telegram

Real calls on 15 December 2026: the agent reads the call, records it on Solana with the CoinGecko price, then grades it and replies with both receipts.

| Making calls | Results |
|---|---|
| <img src="docs/screenshots/telegram-call.jpg" alt="Bot rejecting a too-short call, then recording SOL and BONK calls with CoinGecko prices and onchain receipts" width="320"> | <img src="docs/screenshots/telegram-results.jpg" alt="Bot replying MISS for the SOL and BONK calls with the deciding price, method, record and both receipts" width="320"> |

## Web preview

These screenshots show real Solana devnet calls from 15 December 2026. Follow the links for current results.

| [Leaderboard](https://usecallboard.vercel.app/leaderboard) | [SOL proof and receipts](https://usecallboard.vercel.app/calls/21ab201a-0317-4953-920d-ab8272b4f0a7) |
| --- | --- |
| ![Leaderboard ranked by hit rate](docs/screenshots/leaderboard.png) | ![SOL proof with countdown, price history and receipt](docs/screenshots/sol-proof.png) |

Price data by [CoinGecko](https://www.coingecko.com/en/api).

## Repository layout

```
callboard/
├── backend/          Agent: Telegram bot, call parsing, CoinGecko, Solana receipts, grader, read API
│   ├── src/
│   │   ├── api/          Public read-only HTTP API for the web app (Hono)
│   │   ├── bot/          Telegram bot (grammY) and every message it sends
│   │   ├── coingecko/    CoinGecko client: search, prices, history
│   │   ├── db/           Postgres schema, client and queries
│   │   ├── domain/       Pure logic: grading, formatting
│   │   ├── llm/          Reads a free-text call into structured fields
│   │   ├── services/     Call flow (prepare, confirm) and the grader loop
│   │   ├── solana/       Agent wallet and memo receipts
│   │   ├── config.ts     Environment validation
│   │   └── index.ts      Starts the bot, grader and API together
│   ├── scripts/      Wallet and smoke-test helpers
│   └── .env.example
├── web/              Next.js app (leaderboard, caller profile, proof page); see web/README.md
├── docs/             Architecture notes
├── HANDSHAKE.md      Contract between UI/UX, Frontend and Backend (API shapes, routes, states)
└── TODO.md           What is left before submission, by role
```

## Quick start (backend)

Requirements: Node 20+, Postgres 14+, a Telegram bot token, a CoinGecko API key, an OpenAI (or Anthropic) API key.

```bash
cd backend
cp .env.example .env            # fill it in
npm install
npm run wallet:new              # paste the secret into AGENT_SECRET_KEY, fund the address on devnet
npm run smoke:coingecko         # checks the CoinGecko key and endpoints
npm run smoke:parse             # checks the LLM call parser
npm run dev                     # bot + grader + API on :8080
```

Deploying: the backend runs on Fly.io (`backend/fly.toml`); see `backend/README.md`.

Then message your bot: `SOL above $300 by Friday`.

Other commands:

| Command | What it does |
|---|---|
| `npm test` | Unit tests (grading, parsing, formatting, memo encoding) |
| `npm run typecheck` | TypeScript check |
| `npm run build && npm start` | Production build and run |
| `npm run db:migrate` | Apply the schema (also runs on every start) |
| `npm run wallet:balance` | Agent wallet balance on the configured cluster |

## API docs

The backend serves its own API documentation:

- **Swagger UI:** `/docs` (the root URL redirects there). Every endpoint can be run from the page with "Execute".
- **OpenAPI 3.1 spec:** `/openapi.json`

Locally that is http://localhost:8080/docs. The API is read-only: it lists recorded calls, caller records, the leaderboard and each call's price history and Solana receipts, so anyone can check the agent's work without Telegram.

## How it works

1. A user sends a call to the bot (any message in a private chat; `/call …`, a mention or a reply in groups).
   Telegram bots run in privacy mode, so in a group the bot only receives `/call@BotName`, replies to its own messages, and plain `/call` when it was the last bot to post. Make the bot a group admin (no permissions needed) and it receives everything, so plain `/call` and mentions work too; it still ignores messages not meant for it.
2. An LLM extracts the token, direction, target and deadline into a fixed schema. It never supplies prices. If anything is missing it asks one question back.
3. The agent resolves the token with CoinGecko (listed coins first, then Solana onchain pools, or a mint address directly) and fetches the live price.
4. The bot shows how it read the call, the live price and the move needed, with **Confirm**, **Cancel** and buttons for other matching tokens.
5. On Confirm, the call is stored and written to Solana as a memo from the agent wallet. If the memo fails, nothing is recorded.
6. Every minute the grader batch-prices all open calls. A live price crossing the target before the deadline is a hit. After the deadline, price history between the call and the deadline is checked so a brief touch still counts; otherwise it is a miss.
7. The result is written as a second memo pointing at the first, and the bot replies to the original call with the result, the price that decided it, the method, the caller's record and links.

## How CoinGecko API is used

| Endpoint | Used for |
|---|---|
| `/search` | Resolving a ticker or name to a listed coin |
| `/onchain/search/pools` (network `solana`) | Resolving long-tail Solana tokens that are not listed coins |
| `/onchain/networks/solana/tokens/{address}` and `/tokens/{address}/pools` | Resolving a pasted mint address and its main pool |
| `/simple/price` | Price at call time and live grading for listed coins |
| `/onchain/simple/networks/solana/token_price/{addresses}` | Price at call time and live grading for Solana tokens |
| `/coins/{id}/market_chart/range` | Deadline confirmation and proof-page charts for listed coins |
| `/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}` | Deadline confirmation (candle highs/lows) and charts for Solana tokens |

Every number the agent reports comes from one of these calls, with the time it was fetched. CoinGecko is credited in every bot message and on every web page that shows its data.

## How Solana is used

- The agent has its own wallet. Each confirmed call is a transaction to the SPL Memo program carrying the call as JSON: token, direction, target, deadline, the CoinGecko price at call time and when it was fetched. The transaction timestamp proves when the call was made, and it can't be edited or deleted afterwards.
- Each result is a second memo that references the call's signature, with the result, the deciding price and the method.
- The database is an index of these memos. Anyone can check a call by opening its transaction on Solana Explorer (links are in every bot reply and on every proof page).
- Telegram user ids are never written onchain; the memo holds a salted hash prefix.

## Grading method

- Checked every `GRADER_INTERVAL_SECONDS` (default 60) against the live CoinGecko price.
- After the deadline, the agent checks CoinGecko price history from the call to the deadline. For Solana tokens it uses pool candles and compares the candle high (for "above") or low (for "below") with the target.
- Touching the target counts as a hit.
- Calls must be at least `MIN_CALL_MINUTES` and at most `MAX_CALL_DAYS` away, and the target must be on the far side of the current price.

## Data attribution

Price data by [CoinGecko](https://www.coingecko.com/en/api).

## Built during the hackathon

Callboard is a new project. All of it (agent, bot, grader, API, web app and deployment) was built from 13 to 15 December 2026 for the Long Tail hackathon. The full history is in the commit log.

## Team

- Martins Ngene ([@martins_ngene](https://x.com/martins_ngene))
- [@siri_dev04](https://x.com/siri_dev04)
- [@Dan_Jsoh](https://x.com/Dan_Jsoh)
