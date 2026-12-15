# Callboard backend

Telegram bot, call parser, CoinGecko client, Solana memo receipts, grader and the read API, in one Node.js process.

See the root `README.md` for setup and `../HANDSHAKE.md` for the API contract.

## Environment

All variables are listed with comments in `.env.example`. The process refuses to start and lists what is missing if any required value is absent.

## Deploying (Fly.io)

The bot uses Telegram long polling, so **exactly one machine** must run, and it must never stop. `fly.toml` is set up for that (`auto_stop_machines = "off"`, `min_machines_running = 1`); always deploy with `--ha=false`.

One-time setup, from `backend/`:

```bash
fly auth login
fly launch --no-deploy --copy-config --name <your-app-name>   # keeps fly.toml; say no to any database or Redis it offers
fly mpg create --name callboard-db --region fra              # Developer plan is enough; same region as the app
fly mpg attach <cluster-id> -a <your-app-name>               # sets the DATABASE_URL secret
grep -v -e '^DATABASE_URL' -e '^PORT' -e '^#' -e '^$' -e '=$' .env | fly secrets import   # skips comments and empty values
fly deploy --ha=false
```

Then:

- Check `https://<your-app-name>.fly.dev/health` and `https://<your-app-name>.fly.dev/docs`.
- `fly logs` should show `[bot] @YourBot running`. Stop any local `npm run dev` first: two copies polling the same bot token conflict.
- After the web app is deployed, set its URL: `fly secrets set WEB_BASE_URL=https://<your-web-app>.vercel.app`.
- Later deploys: `fly deploy --ha=false`. If `fly status` ever shows two machines, run `fly scale count 1`.

**Docker anywhere else:** `docker build -t callboard-backend . && docker run --env-file .env -p 8080:8080 callboard-backend`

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
