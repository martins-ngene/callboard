# TODO

Deadline: **15 Dec 2026, 23:59 UTC** (Wednesday 00:59 WAT). Aim to submit by Tuesday 18:00 WAT.

Tick items as they land. Anything that changes the API, routes or call states goes through `HANDSHAKE.md` first.

## Setup (anyone, tonight)

- [ ] Create the Telegram bot with @BotFather; set the name, description and picture
- [ ] Add the bot to the demo group and make it an admin (no permissions needed) so `/call` and mentions reach it
- [ ] Put the CoinGecko key in `backend/.env` and run `npm run smoke:coingecko`
- [ ] Put the LLM key in `backend/.env` and run `npm run smoke:parse`
- [ ] Generate the agent wallet (`npm run wallet:new`) and fund it with devnet SOL
- [ ] Local Postgres: `docker compose up -d db` (Fly Managed Postgres for production)
- [ ] Push to a public GitHub repo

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
- [ ] Run end to end against real keys: one call in a DM, one in a group, confirm, see the memo on Explorer
- [ ] Tune the parser prompt with `npm run smoke:parse` on real messages from crypto Telegram groups
- [ ] Deploy to Fly.io (`backend/README.md`) with Managed Postgres, and set `WEB_BASE_URL` to the web app URL
- [ ] Confirm the grader resolves a short call (15 minutes) and replies in the chat
- [ ] Check the `/onchain/search/pools` and OHLCV responses match the client's field names; adjust if not
- [ ] Stretch: daily digest posted to a group
- [ ] Stretch: X as a second input
- [ ] README: add bot handle, web link, API docs link (`<backend URL>/docs`), screenshots/GIFs

## Frontend (web)

- [ ] `npx create-next-app@latest web` (TypeScript, App Router, Tailwind)
- [ ] `/leaderboard`, `/callers/[username]`, `/calls/[id]` using the shapes in `HANDSHAKE.md`
- [ ] Proof page chart: price line, target line, call and deadline markers, result marker
- [ ] Open Graph image for `/calls/[id]`
- [ ] "Price data by CoinGecko" on every page
- [ ] Animations from the brief (row stagger, hit-rate count-up, chart draw, hit stamp, miss strike-through, countdown ring, copy button)
- [ ] Deploy on Vercel, send the URL to Backend for `WEB_BASE_URL`

## UI/UX

- [ ] Review and rewrite bot copy in `backend/src/bot/messages.ts`
- [ ] Designs: leaderboard, caller profile, proof page, call states
- [ ] Bot profile picture and description
- [ ] Demo script and storyboard (3 minutes)
- [ ] 2 to 4 screenshots or GIFs for the README

## Demo and submission

- [ ] From Monday morning, make short real calls (15 to 60 minutes) through the bot so real results exist
- [ ] Record the demo: call in a group, receipt, Explorer memo, a resolved result, proof page, leaderboard
- [ ] Fresh-account test: a Telegram account that never used the bot makes and confirms a call
- [ ] Check the agent wallet balance before judging and top it up
- [ ] Submit on Superteam Earn, AI Agents track only
