# HANDSHAKE

The contract between UI/UX, Frontend and Backend. If you need something to change here, change this file first in its own commit, tell the team, then change the code.

## Who owns what

| Area | Owner | Lives in |
|---|---|---|
| Bot message wording | UI/UX | `backend/src/bot/messages.ts` (UI/UX edits the strings; Backend reviews) |
| Web pages (leaderboard, caller profile, proof page) | Frontend | `web/` |
| Visual design, call states, proof card | UI/UX | Figma, linked in `docs/` |
| Agent, bot logic, CoinGecko, Solana, grader, API | Backend | `backend/` |
| This contract | Everyone | `HANDSHAKE.md` |

## Environments

| Thing | Local | Deployed |
|---|---|---|
| Backend API | `http://localhost:8080` | `https://callboard-api.fly.dev` (Fly.io, fra) |
| Web app | `http://localhost:3000` | `https://usecallboard.vercel.app` (Vercel) |
| Solana cluster | devnet | devnet |

- Frontend reads the API base URL from `NEXT_PUBLIC_API_URL`.
- Backend builds proof-page links from `WEB_BASE_URL`, so the web routes below must exist exactly as written.

## Web routes the bot links to

| Route | Page |
|---|---|
| `/leaderboard` | Leaderboard |
| `/callers/:username` | Caller profile (Telegram username, without `@`) |
| `/calls/:id` | Proof page for one call (`id` is a UUID) |

## Call states

Every call is in exactly one state. Show state with an icon and a word, never with color alone.

| State | Meaning | Bot icon | Suggested web label |
|---|---|---|---|
| `open` | Recorded onchain, deadline not reached, target not reached | ⏳ | Open |
| `open` and within 5% of target | Same as open; UI-only highlight | ⏳ | Close to target |
| `hit` | Target reached before the deadline | ✅ | Hit |
| `miss` | Deadline passed without reaching the target | ❌ | Missed |

`resolveMethod` says how a result was decided:

- `live_price`: a live CoinGecko price crossed the target before the deadline.
- `ohlcv_confirmation`: after the deadline, CoinGecko price history (candle highs/lows for Solana pools) showed the target was touched.
- `deadline`: the deadline passed and history showed no touch.

## API (read-only, JSON, GET only)

Live docs: `GET /docs` (Swagger UI) and `GET /openapi.json` (OpenAPI 3.1). The spec lives in `backend/src/api/openapi.ts`; update it together with this section.

Base: `NEXT_PUBLIC_API_URL`. Every response that shows CoinGecko data includes `attribution`; render it on the page.

```ts
type Attribution = { text: string; url: string };

type Token = {
  kind: "coin" | "onchain";        // listed CoinGecko coin, or Solana token found onchain
  ref: string;                      // CoinGecko coin id, or Solana mint address
  symbol: string;
  name: string;
  poolAddress: string | null;       // onchain tokens only
};

type Receipt = { signature: string; url: string } | null;  // url = Solana Explorer (devnet)

type Call = {
  id: string;
  caller?: { username: string | null; displayName: string };
  token: Token;
  direction: "above" | "below";
  targetPrice: number;              // USD
  priceAtCall: number;              // USD, from CoinGecko
  priceSourceAt: string;            // ISO time the price was fetched
  neededMovePct: number;            // e.g. 24.4 or -20
  calledAt: string;                 // ISO
  deadline: string;                 // ISO
  status: "open" | "hit" | "miss";
  resolvedAt: string | null;
  resolvePrice: number | null;
  resolveMethod: "live_price" | "ohlcv_confirmation" | "deadline" | null;
  lastPrice: number | null;         // latest price seen by the grader
  lastCheckedAt: string | null;
  rawText: string;                  // what the caller typed
  receipts: { call: Receipt; result: Receipt };
};

type CallerStats = {
  username: string | null;
  displayName: string;
  total: number;
  open: number;
  hits: number;
  misses: number;
  hitRate: number | null;           // 0..1 over resolved calls; null if none resolved
  avgMovePct: number | null;
};

type PricePoint = { t: number; price: number; high?: number; low?: number };  // t = unix ms
```

| Endpoint | Response |
|---|---|
| `GET /health` | `{ ok: true, time: string }` |
| `GET /v1/meta` | `{ cluster, agentWallet: { address, url }, grading: { intervalSeconds, method }, leaderboardMinResolved, attribution }` |
| `GET /v1/leaderboard?min=3` | `{ minResolved: number, callers: Array<CallerStats & { rank: number }>, attribution }` |
| `GET /v1/callers/:username` | `{ caller: CallerStats, calls: Call[], attribution }` or `404 { error: "not_found" }` |
| `GET /v1/calls?status=open\|hit\|miss&limit=20` | `{ calls: Call[], attribution }` (newest first, max 100) |
| `GET /v1/calls/:id` | `{ call: Call, series: PricePoint[], attribution }` or `404` |

Notes for the proof page chart:

- `series` covers 30 minutes before the call to 30 minutes after the result (or to now for open calls).
- Draw `targetPrice` as a horizontal line, mark `calledAt` and `deadline`, and mark `resolvedAt`/`resolvePrice` for a hit.
- For onchain tokens, points carry `high` and `low`; listed coins have `price` only.
- `series` can be empty if CoinGecko has no history for the window. Show the call details without the chart in that case.

## Onchain receipts (what judges can verify)

Every confirmed call is a memo transaction from the agent wallet (`/v1/meta.agentWallet`). The memo is JSON:

```json
{"app":"callboard","v":1,"kind":"call","id":"<call uuid>","by":"<hashed telegram user>","tok":"<coin id or mint>","sym":"BONK","dir":"above","tgt":0.00005,"p0":0.0000243,"p0t":1765700000,"dl":1765900000}
```

When a call resolves, a second memo points back to the first:

```json
{"app":"callboard","v":1,"kind":"result","id":"<call uuid>","call_tx":"<call signature>","res":"hit","px":0.0000512,"at":1765800000,"m":"live_price"}
```

The raw Telegram user id is never written onchain; `by` is a salted hash prefix.

## Rules everyone follows

- No API keys, wallet keys or `.env` files in git. Use `.env.example` for new variables.
- Every screen or message showing CoinGecko data shows "Price data by CoinGecko" with a link.
- No seeded or invented calls anywhere, including screenshots and the demo. Only real calls recorded onchain.
- Conventional commit messages (`feat:`, `fix:`, `docs:`, `chore:`), one feature per commit.
