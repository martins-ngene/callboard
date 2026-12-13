# Callboard backend

Telegram bot, call parser, CoinGecko client, Solana memo receipts, grader and the read API, in one Node.js process.

See the root `README.md` for setup and `../HANDSHAKE.md` for the API contract.

## Environment

All variables are listed with comments in `.env.example`. The process refuses to start and lists what is missing if any required value is absent.

## Deploying

Any host that keeps a long-running process works (the bot uses long polling, so no webhook URL is needed).

**Render:** New → Web Service from the repo, root directory `backend`, build command `npm ci && npm run build`, start command `npm start`, health check path `/health`. Add a Render Postgres instance and paste its internal URL into `DATABASE_URL`. Add the other variables from `.env.example`.

**Docker:** `docker build -t callboard-backend . && docker run --env-file .env -p 8080:8080 callboard-backend`

Run only one instance at a time: two bot processes polling the same token conflict.

## Code map

| File | Purpose |
|---|---|
| `src/index.ts` | Starts migrations, bot, grader, balance watch and API |
| `src/services/calls.ts` | prepare → confirm flow for a call |
| `src/services/grader.ts` | Grading loop and result memos |
| `src/domain/grading.ts` | Pure hit/miss rules (unit tested) |
| `src/llm/parseCall.ts` | LLM extraction with a fixed JSON schema |
| `src/coingecko/client.ts` | Every CoinGecko call |
| `src/solana/memo.ts` | Agent wallet, memo payloads, Explorer links |
| `src/bot/messages.ts` | Every message the bot sends (UI/UX owns the wording) |
| `src/api/server.ts` | Read API for the web app |
| `src/api/openapi.ts` | OpenAPI spec and Swagger UI page (`/openapi.json`, `/docs`) |
| `src/db/schema.sql`, `src/db/repo.ts` | Tables and queries |
