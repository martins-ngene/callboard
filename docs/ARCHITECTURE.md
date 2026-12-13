# Architecture

One Node.js process runs three things that share a Postgres database:

```
Telegram ──► Bot (grammY) ──► services/calls ──► LLM parser ──► CoinGecko ──► pending_calls
                                     │                                          │
                                     │ Confirm                                  │
                                     ▼                                          │
                              calls table ◄──── Solana memo (agent wallet) ◄────┘
                                     ▲
           Grader loop (every 60 s) ─┤──► CoinGecko live prices / history ──► result memo ──► Telegram reply
                                     │
                  Read API (Hono) ───┘──► Web app (Next.js)
```

## Flow of a call

1. **prepare** (`services/calls.ts`): rate limit → LLM parse → deadline bounds → token resolution → live price → target and direction checks → `pending_calls` row. Nothing is onchain yet.
2. **confirm**: the pending row is deleted atomically (a double tap can't record twice) → caller upserted → `calls` row → memo written → signature stored. If the memo fails the row is deleted, so every call on the board has a receipt.
3. **grade** (`services/grader.ts`): open calls with a receipt are batch-priced. Before the deadline a crossing live price is a hit. After the deadline, history from call to deadline is checked; candle highs/lows are used for Solana pools. `resolveCall` only updates `status = 'open'` rows, so two workers can't resolve one call twice.
4. **notify**: result memo written (best effort) → bot replies to the original call message.

## Design choices

- **The LLM only extracts text.** Prices, token identity and every number in replies come from CoinGecko, so answers stay grounded.
- **Confirmation before recording.** The user sees how the call was read and can switch to another matching token before anything is written onchain.
- **Memo program, no custom program.** Nothing to deploy or audit in 48 hours, and receipts are readable on any explorer.
- **Agent wallet signs.** Users need no wallet to take part, which keeps the Telegram flow to one tap.
- **Single process.** Bot (long polling), grader and API share one deploy. Split them later if needed.

## Failure handling

| Failure | Behaviour |
|---|---|
| CoinGecko 429 | Retries with backoff (3 attempts); responses cached 20 s to 5 min by endpoint |
| CoinGecko error during grading | Logged; the call stays open and is retried next tick |
| Memo fails on confirm | Call deleted, user told nothing was recorded |
| Result memo fails | Result still stored and announced; `result_signature` stays null |
| Wallet low | Warning logged and sent to `ADMIN_CHAT_ID` every 10 minutes |
| LLM returns malformed output | Validated with zod; the user is asked to rephrase |
