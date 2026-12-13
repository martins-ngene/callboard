-- Callboard schema. Idempotent: safe to run on every start.
-- The Solana memo is the source of truth for a call; these tables index it.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS callers (
  id            SERIAL PRIMARY KEY,
  tg_user_id    BIGINT UNIQUE NOT NULL,
  username      TEXT,
  display_name  TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS callers_username_lower ON callers (lower(username)) WHERE username IS NOT NULL;

-- A call waiting for the caller to tap Confirm in Telegram.
CREATE TABLE IF NOT EXISTS pending_calls (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tg_user_id  BIGINT NOT NULL,
  chat_id     BIGINT NOT NULL,
  message_id  BIGINT NOT NULL,
  payload     JSONB NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS calls (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  caller_id          INTEGER NOT NULL REFERENCES callers(id),
  chat_id            BIGINT NOT NULL,
  message_id         BIGINT NOT NULL,
  raw_text           TEXT NOT NULL,

  -- token
  token_kind         TEXT NOT NULL CHECK (token_kind IN ('coin', 'onchain')),
  token_ref          TEXT NOT NULL,          -- CoinGecko coin id, or Solana mint address
  pool_address       TEXT,                   -- main pool for onchain tokens (OHLCV)
  symbol             TEXT NOT NULL,
  name               TEXT NOT NULL,

  -- the call
  direction          TEXT NOT NULL CHECK (direction IN ('above', 'below')),
  target_price       NUMERIC NOT NULL,
  deadline           TIMESTAMPTZ NOT NULL,
  price_at_call      NUMERIC NOT NULL,
  price_source_at    TIMESTAMPTZ NOT NULL,   -- when the CoinGecko price was fetched
  called_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- onchain receipts
  memo_signature     TEXT,
  result_signature   TEXT,

  -- resolution
  status             TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'hit', 'miss')),
  resolved_at        TIMESTAMPTZ,
  resolve_price      NUMERIC,
  resolve_method     TEXT,                   -- 'live_price' | 'ohlcv_confirmation' | 'deadline'
  last_checked_at    TIMESTAMPTZ,
  last_price         NUMERIC
);
CREATE INDEX IF NOT EXISTS calls_status_deadline ON calls (status, deadline);
CREATE INDEX IF NOT EXISTS calls_caller ON calls (caller_id, called_at DESC);
