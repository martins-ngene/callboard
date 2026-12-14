# Callboard web

Read-only Next.js app: leaderboard, caller profiles and a proof page per call. It reads from the backend API; it never talks to CoinGecko or Solana directly.

## Create the app

From the repo root:

```bash
npx create-next-app@latest web --ts --app --tailwind --eslint --src-dir --import-alias "@/*"
```

(If this folder already exists, move this README aside first, then restore it.)

Add `web/.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:8080
```

## Pages

| Route | Data | Notes |
|---|---|---|
| `/` | `GET /v1/calls?limit=20`, `GET /v1/meta` | Recent calls, how grading works, agent wallet link |
| `/leaderboard` | `GET /v1/leaderboard` | Rank, caller, hit rate, hits/resolved, open calls |
| `/callers/[username]` | `GET /v1/callers/:username` | Stats and call history |
| `/calls/[id]` | `GET /v1/calls/:id` | Proof page: call details, chart, receipts, result |

Response shapes, call states and routes are fixed in `../HANDSHAKE.md`. The bot links to `/calls/[id]`, `/callers/[username]` and `/leaderboard`, so keep those paths.

## Must-haves

- "Price data by CoinGecko" with a link on every page (use `attribution` from the API).
- Links to both Solana Explorer receipts on the proof page.
- Open Graph image for `/calls/[id]` so a shared link shows the call and result.
- Respect `prefers-reduced-motion`.

## Suggested libraries

- Charts: `recharts` or `lightweight-charts`
- Motion: `framer-motion`
- OG images: `next/og`
