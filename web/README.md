# Callboard web

Next.js App Router, TypeScript and the v3 design tokens. See [HANDSHAKE](../HANDSHAKE.md) for the API contract. Only display real recorded calls.

## Local development

From the repository root run `docker compose up -d db web`. The first start installs Linux dependencies in a separate volume. Follow `docker compose logs -f web` until Next.js is ready, then open http://localhost:3000. PostgreSQL is on localhost:5432 with the defaults from backend/.env.example. The schema loads on first volume creation.

Without backend credentials the pages show an unavailable state. To connect the agent, complete the [backend setup](../README.md) and run `docker compose --profile agent up -d --build backend` instead of running the bot on the host. Run only one polling instance. Check http://localhost:8080/health and http://localhost:8080/docs. Stop with `docker compose --profile agent down` to keep database data.

For host development start only `docker compose up -d db`, then from web/ run:

```sh
cp -n .env.example .env.local
npm ci
npm run dev
```

Set NEXT_PUBLIC_API_URL to the API origin. Compose overrides it for server requests with API_INTERNAL_URL so the container can reach the host. Keep keys out of web/. Run `npm run lint` and `npm run build` before shipping.

## Screens and data

- `/` and `/leaderboard` share the ranked and early-days views. Both use the API's minimum resolved count. The hero totals come from `leaderboard?min=0`. A plus sign indicates a lower bound at the API limit.
- The 7-day and 30-day filters use calls made in the selected period, grouped by public Telegram username. If the latest 100 calls do not cover that window, the view explains the limitation. The best call is the hit with the largest absolute required move. Incomplete history switches that column to the latest hit.
- `/callers/[username]` shows the record strip, active calls and history. The API returns at most 100 calls per profile.
- `/calls/[id]` displays the verdict, available Solana receipts, grading method and a chart when price history exists. An open call within 5% of target gets the close sticker. Prices older than three minutes trigger a warning. Times are UTC.
- `/calls/[id]/opengraph-image` renders a 1200 × 630 share image. Set WEB_BASE_URL to the public origin before deployment and confirm TELEGRAM_BOT_USERNAME without the @ prefix.

The design handoff's example calls are excluded. The UI uses the supplied v3 tokens, locally hosted Archivo and JetBrains Mono, and reduced-motion overrides. Group membership and wallet linking are unavailable in the current API.
