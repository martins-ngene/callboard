import { db } from "./client.js";

export interface CallerRow {
  id: number;
  tg_user_id: number;
  username: string | null;
  display_name: string;
}

export interface CallRow {
  id: string;
  caller_id: number;
  chat_id: number;
  message_id: number;
  raw_text: string;
  token_kind: "coin" | "onchain";
  token_ref: string;
  pool_address: string | null;
  symbol: string;
  name: string;
  direction: "above" | "below";
  target_price: number;
  deadline: Date;
  price_at_call: number;
  price_source_at: Date;
  called_at: Date;
  memo_signature: string | null;
  result_signature: string | null;
  status: "open" | "hit" | "miss";
  resolved_at: Date | null;
  resolve_price: number | null;
  resolve_method: string | null;
  last_checked_at: Date | null;
  last_price: number | null;
}

export interface PendingPayload {
  rawText: string;
  direction: "above" | "below";
  targetPrice: number;
  deadline: string; // ISO
  priceAtCall: number;
  priceSourceAt: string; // ISO
  /** Index into candidates of the chosen token */
  chosen: number;
  candidates: Array<{ kind: "coin" | "onchain"; ref: string; symbol: string; name: string; poolAddress?: string }>;
  /** Kept so a different candidate can be re-priced: the original target if given as percent. */
  targetKind: "price" | "percent";
  targetValue: number;
  replyToMessageId: number;
}

export async function upsertCaller(u: { tgUserId: number; username?: string; displayName: string }): Promise<CallerRow> {
  const r = await db().query<CallerRow>(
    `INSERT INTO callers (tg_user_id, username, display_name)
     VALUES ($1, $2, $3)
     ON CONFLICT (tg_user_id) DO UPDATE SET username = EXCLUDED.username, display_name = EXCLUDED.display_name
     RETURNING id, tg_user_id, username, display_name`,
    [u.tgUserId, u.username ?? null, u.displayName],
  );
  return r.rows[0]!;
}

export async function findCallerByUsername(username: string): Promise<CallerRow | null> {
  const r = await db().query<CallerRow>(
    `SELECT id, tg_user_id, username, display_name FROM callers WHERE lower(username) = lower($1)`,
    [username.replace(/^@/, "")],
  );
  return r.rows[0] ?? null;
}

export async function findCallerByTgId(tgUserId: number): Promise<CallerRow | null> {
  const r = await db().query<CallerRow>(`SELECT id, tg_user_id, username, display_name FROM callers WHERE tg_user_id = $1`, [tgUserId]);
  return r.rows[0] ?? null;
}

// ---------- pending confirmations ----------

export async function createPending(p: { tgUserId: number; chatId: number; messageId: number; payload: PendingPayload; ttlMinutes?: number }): Promise<string> {
  const r = await db().query<{ id: string }>(
    `INSERT INTO pending_calls (tg_user_id, chat_id, message_id, payload, expires_at)
     VALUES ($1, $2, $3, $4, now() + ($5 || ' minutes')::interval) RETURNING id`,
    [p.tgUserId, p.chatId, p.messageId, JSON.stringify(p.payload), String(p.ttlMinutes ?? 10)],
  );
  return r.rows[0]!.id;
}

export async function getPending(id: string): Promise<{ id: string; tg_user_id: number; chat_id: number; message_id: number; payload: PendingPayload; expired: boolean } | null> {
  const r = await db().query(
    `SELECT id, tg_user_id, chat_id, message_id, payload, expires_at < now() AS expired FROM pending_calls WHERE id = $1`,
    [id],
  );
  return (r.rows[0] as never) ?? null;
}

export async function updatePending(id: string, payload: PendingPayload): Promise<void> {
  await db().query(`UPDATE pending_calls SET payload = $2 WHERE id = $1`, [id, JSON.stringify(payload)]);
}

/** Deletes and returns true only for the first caller, so a double tap can't record twice. */
export async function takePending(id: string): Promise<boolean> {
  const r = await db().query(`DELETE FROM pending_calls WHERE id = $1`, [id]);
  return (r.rowCount ?? 0) > 0;
}

export async function purgeExpiredPending(): Promise<void> {
  await db().query(`DELETE FROM pending_calls WHERE expires_at < now() - interval '1 hour'`);
}

// ---------- calls ----------

export async function countCallsSince(callerId: number, since: Date): Promise<number> {
  const r = await db().query<{ n: number }>(`SELECT count(*)::int AS n FROM calls WHERE caller_id = $1 AND called_at >= $2`, [callerId, since]);
  return r.rows[0]!.n;
}

export async function insertCall(c: {
  callerId: number;
  chatId: number;
  messageId: number;
  rawText: string;
  tokenKind: "coin" | "onchain";
  tokenRef: string;
  poolAddress?: string;
  symbol: string;
  name: string;
  direction: "above" | "below";
  targetPrice: number;
  deadline: Date;
  priceAtCall: number;
  priceSourceAt: Date;
}): Promise<CallRow> {
  const r = await db().query<CallRow>(
    `INSERT INTO calls (caller_id, chat_id, message_id, raw_text, token_kind, token_ref, pool_address, symbol, name,
                        direction, target_price, deadline, price_at_call, price_source_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
    [c.callerId, c.chatId, c.messageId, c.rawText, c.tokenKind, c.tokenRef, c.poolAddress ?? null, c.symbol, c.name,
     c.direction, c.targetPrice, c.deadline, c.priceAtCall, c.priceSourceAt],
  );
  return r.rows[0]!;
}

export async function deleteCall(id: string): Promise<void> {
  await db().query(`DELETE FROM calls WHERE id = $1 AND memo_signature IS NULL`, [id]);
}

export async function setMemoSignature(id: string, sig: string): Promise<void> {
  await db().query(`UPDATE calls SET memo_signature = $2 WHERE id = $1`, [id, sig]);
}

export async function setResultSignature(id: string, sig: string): Promise<void> {
  await db().query(`UPDATE calls SET result_signature = $2 WHERE id = $1`, [id, sig]);
}

/** Open calls that have an onchain receipt. Calls whose memo failed are never graded. */
export async function openCalls(): Promise<CallRow[]> {
  const r = await db().query<CallRow>(`SELECT * FROM calls WHERE status = 'open' AND memo_signature IS NOT NULL ORDER BY deadline ASC`);
  return r.rows;
}

export async function touchCall(id: string, lastPrice: number): Promise<void> {
  await db().query(`UPDATE calls SET last_checked_at = now(), last_price = $2 WHERE id = $1`, [id, lastPrice]);
}

/** Sets the result once. Returns false if another worker already resolved it. */
export async function resolveCall(id: string, v: { status: "hit" | "miss"; at: Date; price: number | null; method: string }): Promise<boolean> {
  const r = await db().query(
    `UPDATE calls SET status = $2, resolved_at = $3, resolve_price = $4, resolve_method = $5
     WHERE id = $1 AND status = 'open'`,
    [id, v.status, v.at, v.price, v.method],
  );
  return (r.rowCount ?? 0) > 0;
}

export async function getCall(id: string): Promise<(CallRow & { caller_username: string | null; caller_display_name: string }) | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const r = await db().query(
    `SELECT c.*, k.username AS caller_username, k.display_name AS caller_display_name
     FROM calls c JOIN callers k ON k.id = c.caller_id WHERE c.id = $1`,
    [id],
  );
  return (r.rows[0] as never) ?? null;
}

export interface CallerStats {
  caller_id: number;
  username: string | null;
  display_name: string;
  total: number;
  open: number;
  hits: number;
  misses: number;
  hit_rate: number | null; // 0..1 over resolved calls
  avg_move_pct: number | null; // average |move needed| over all calls
}

const STATS_SQL = `
  SELECT k.id AS caller_id, k.username, k.display_name,
         count(c.id)::int AS total,
         count(*) FILTER (WHERE c.status = 'open')::int AS open,
         count(*) FILTER (WHERE c.status = 'hit')::int AS hits,
         count(*) FILTER (WHERE c.status = 'miss')::int AS misses,
         CASE WHEN count(*) FILTER (WHERE c.status IN ('hit','miss')) = 0 THEN NULL
              ELSE (count(*) FILTER (WHERE c.status = 'hit'))::float / count(*) FILTER (WHERE c.status IN ('hit','miss')) END AS hit_rate,
         avg(abs((c.target_price - c.price_at_call) / NULLIF(c.price_at_call, 0)) * 100)::float AS avg_move_pct
  FROM callers k JOIN calls c ON c.caller_id = k.id AND c.memo_signature IS NOT NULL`;

export async function callerStats(callerId: number): Promise<CallerStats | null> {
  const r = await db().query<CallerStats>(`${STATS_SQL} WHERE k.id = $1 GROUP BY k.id`, [callerId]);
  return r.rows[0] ?? null;
}

export async function leaderboard(minResolved: number, limit = 50): Promise<CallerStats[]> {
  const r = await db().query<CallerStats>(
    `${STATS_SQL} GROUP BY k.id
     HAVING count(*) FILTER (WHERE c.status IN ('hit','miss')) >= $1
     ORDER BY hit_rate DESC NULLS LAST, hits DESC, total DESC
     LIMIT $2`,
    [minResolved, limit],
  );
  return r.rows;
}

export async function callsForCaller(callerId: number, limit = 20): Promise<CallRow[]> {
  const r = await db().query<CallRow>(
    `SELECT * FROM calls WHERE caller_id = $1 AND memo_signature IS NOT NULL ORDER BY called_at DESC LIMIT $2`,
    [callerId, limit],
  );
  return r.rows;
}

export async function recentCalls(limit = 20, status?: "open" | "hit" | "miss"): Promise<Array<CallRow & { caller_username: string | null; caller_display_name: string }>> {
  const r = await db().query(
    `SELECT c.*, k.username AS caller_username, k.display_name AS caller_display_name
     FROM calls c JOIN callers k ON k.id = c.caller_id
     WHERE c.memo_signature IS NOT NULL AND ($2::text IS NULL OR c.status = $2)
     ORDER BY c.called_at DESC LIMIT $1`,
    [limit, status ?? null],
  );
  return r.rows as never;
}
