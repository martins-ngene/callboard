# TODO

Deadline: **15 Dec 2026, 23:59 UTC** (Wednesday 00:59 WAT). Aim to submit by Tuesday 18:00 WAT.

Tick items as they land. Anything that changes the API, routes or call states goes through `HANDSHAKE.md` first.

## Setup (anyone, tonight)

- [x] Create the Telegram bot with @BotFather; set the name, description and picture (@callboardy_bot)
- [ ] Add the bot to the demo group and make it an admin (no permissions needed) so `/call` and mentions reach it
- [x] Put the CoinGecko key in `backend/.env` and run `npm run smoke:coingecko`
- [x] Put the LLM key in `backend/.env` and run `npm run smoke:parse`
- [x] Generate the agent wallet (`npm run wallet:new`) and fund it with devnet SOL
- [x] Local Postgres: `docker compose up -d db` (Fly Managed Postgres for production)
- [x] Push to a public GitHub repo

## Backend

Done:
- [x] Project scaffold, config validation, `.env.example`
- [x] Postgres schema and queries
- [x] CoinGecko client: search, onchain pool search, mint lookup, prices, history, caching, retry on 429
- [x] LLM call parser (OpenAI or Anthropic) with a fixed schema and validation
- [x] Solana memo receipts from the agent wallet (call and result)
- [x] Telegram bot: calls in DMs and groups, confirm/cancel/switch-token buttons, /mycalls, /leaderboard, /caller, /help
- [x] Grader loop with live checks and history confirmation after the deadline
- [x] Public read API for the web app
- [x] OpenAPI spec and Swagger UI at `/docs`
- [x] Low wallet balance alert
- [x] Unit tests for grading, parsing, formatting and memo encoding

Left:
- [x] Run end to end against real keys in a DM: call, confirm, memo on Explorer
- [ ] Same in a group with the bot as admin
- [ ] Tune the parser prompt with `npm run smoke:parse` on real messages from crypto Telegram groups
- [x] Deploy to Fly.io with Managed Postgres in fra (https://callboard-api.fly.dev, docs at /docs)
- [ ] Set `WEB_BASE_URL=https://usecallboard.vercel.app` on Fly and Vercel, and check Proof page links open from Telegram
- [x] Confirm the grader resolves a short call and replies in the chat (10-minute calls, locally and on Fly)
- [ ] Check the `/onchain/search/pools` and OHLCV responses match the client's field names; adjust if not
- [ ] Stretch: daily digest posted to a group
- [ ] Stretch: X as a second input
- [x] README: add bot handle, web link, API docs link (`<backend URL>/docs`), screenshots/GIFs

## Frontend (web)

- [x] `npx create-next-app@latest web` (TypeScript, App Router, Tailwind)
- [x] `/leaderboard`, `/callers/[username]`, `/calls/[id]` using the shapes in `HANDSHAKE.md`
- [x] Proof page chart: price line, target line, call and deadline markers, result marker
- [x] Check the chart with real CoinGecko history on a deployed proof page
- [x] Open Graph image for `/calls/[id]`
- [x] "Price data by CoinGecko" on every page
- [x] Animations from the brief (row stagger, hit-rate count-up, chart draw, hit stamp, miss strike-through, countdown ring, copy button)
- [x] Deploy on Vercel (https://usecallboard.vercel.app)

## UI/UX

- [ ] Review and rewrite bot copy in `backend/src/bot/messages.ts`
- [x] Designs: leaderboard, caller profile, proof page, call states
- [x] Bot profile picture and description
- [ ] Demo script and storyboard (3 minutes)
- [x] 2 to 4 screenshots or GIFs for the README

## Demo and submission

- [ ] From Monday morning, make short real calls (15 to 60 minutes) through the bot so real results exist
- [ ] Record the demo: call in a group, receipt, Explorer memo, a resolved result, proof page, leaderboard
- [ ] Fresh-account test: a Telegram account that never used the bot makes and confirms a call
- [ ] Check the agent wallet balance before judging and top it up
- [ ] Submit on Superteam Earn, AI Agents track only
