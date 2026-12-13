import { Hono } from "hono";
import { cors } from "hono/cors";
import { config } from "../config.js";
import { ATTRIBUTION, ATTRIBUTION_URL, priceHistory } from "../coingecko/client.js";
import * as repo from "../db/repo.js";
import type { CallRow, CallerStats } from "../db/repo.js";
import { neededMovePct } from "../domain/grading.js";
import { openApiSpec, swaggerHtml } from "./openapi.js";
import { agentWallet, explorerAddressUrl, explorerTxUrl } from "../solana/memo.js";

/**
 * Public, read-only API for the web app. Response shapes are documented in HANDSHAKE.md;
 * change them there first, then here.
 */

const attribution = { text: ATTRIBUTION, url: ATTRIBUTION_URL };

function callDto(c: CallRow & { caller_username?: string | null; caller_display_name?: string }) {
  return {
    id: c.id,
    caller: c.caller_display_name !== undefined ? { username: c.caller_username ?? null, displayName: c.caller_display_name } : undefined,
    token: { kind: c.token_kind, ref: c.token_ref, symbol: c.symbol, name: c.name, poolAddress: c.pool_address },
    direction: c.direction,
    targetPrice: c.target_price,
    priceAtCall: c.price_at_call,
    priceSourceAt: new Date(c.price_source_at).toISOString(),
    neededMovePct: neededMovePct(c.price_at_call, c.target_price),
    calledAt: new Date(c.called_at).toISOString(),
    deadline: new Date(c.deadline).toISOString(),
    status: c.status,
    resolvedAt: c.resolved_at ? new Date(c.resolved_at).toISOString() : null,
    resolvePrice: c.resolve_price,
    resolveMethod: c.resolve_method,
    lastPrice: c.last_price,
    lastCheckedAt: c.last_checked_at ? new Date(c.last_checked_at).toISOString() : null,
    rawText: c.raw_text,
    receipts: {
      call: c.memo_signature ? { signature: c.memo_signature, url: explorerTxUrl(c.memo_signature) } : null,
      result: c.result_signature ? { signature: c.result_signature, url: explorerTxUrl(c.result_signature) } : null,
    },
  };
}

function statsDto(s: CallerStats) {
  return {
    username: s.username,
    displayName: s.display_name,
    total: s.total,
    open: s.open,
    hits: s.hits,
    misses: s.misses,
    hitRate: s.hit_rate,
    avgMovePct: s.avg_move_pct,
  };
}

export function createApi(): Hono {
  const app = new Hono();
  const origin = config().WEB_BASE_URL;
  app.use("/v1/*", cors({ origin: [origin, "http://localhost:3000"], allowMethods: ["GET"] }));

  app.get("/health", (c) => c.json({ ok: true, time: new Date().toISOString() }));

  // API docs: OpenAPI spec and Swagger UI. The server URL is taken from the request so it works on any host.
  const publicOrigin = (c: { req: { url: string; header: (n: string) => string | undefined } }) => {
    const u = new URL(c.req.url);
    const proto = c.req.header("x-forwarded-proto") ?? u.protocol.replace(":", "");
    const host = c.req.header("x-forwarded-host") ?? u.host;
    return `${proto}://${host}`;
  };
  app.get("/openapi.json", (c) => c.json(openApiSpec(publicOrigin(c))));
  app.get("/docs", (c) => c.html(swaggerHtml("/openapi.json")));
  app.get("/", (c) => c.redirect("/docs"));

  app.get("/v1/meta", (c) =>
    c.json({
      cluster: config().SOLANA_CLUSTER,
      agentWallet: { address: agentWallet().publicKey.toBase58(), url: explorerAddressUrl(agentWallet().publicKey.toBase58()) },
      grading: {
        intervalSeconds: config().GRADER_INTERVAL_SECONDS,
        method:
          "Open calls are checked against the live CoinGecko price every interval. After the deadline, CoinGecko price history (candle highs and lows for Solana pools) between the call and the deadline is checked so a brief touch still counts.",
      },
      leaderboardMinResolved: config().LEADERBOARD_MIN_RESOLVED,
      attribution,
    }),
  );

  app.get("/v1/leaderboard", async (c) => {
    const min = Number(c.req.query("min") ?? config().LEADERBOARD_MIN_RESOLVED);
    const rows = await repo.leaderboard(Number.isFinite(min) ? min : config().LEADERBOARD_MIN_RESOLVED, 100);
    return c.json({ minResolved: min, callers: rows.map((r, i) => ({ rank: i + 1, ...statsDto(r) })), attribution });
  });

  app.get("/v1/callers/:username", async (c) => {
    const caller = await repo.findCallerByUsername(c.req.param("username"));
    if (!caller) return c.json({ error: "not_found" }, 404);
    const [stats, list] = await Promise.all([repo.callerStats(caller.id), repo.callsForCaller(caller.id, 100)]);
    return c.json({
      caller: stats ? statsDto(stats) : { username: caller.username, displayName: caller.display_name, total: 0, open: 0, hits: 0, misses: 0, hitRate: null, avgMovePct: null },
      calls: list.map(callDto),
      attribution,
    });
  });

  app.get("/v1/calls", async (c) => {
    const s = c.req.query("status");
    const status = s === "open" || s === "hit" || s === "miss" ? s : undefined;
    const limit = Math.min(Number(c.req.query("limit") ?? 20) || 20, 100);
    const rows = await repo.recentCalls(limit, status);
    return c.json({ calls: rows.map(callDto), attribution });
  });

  app.get("/v1/calls/:id", async (c) => {
    const call = await repo.getCall(c.req.param("id"));
    if (!call || !call.memo_signature) return c.json({ error: "not_found" }, 404);
    const from = new Date(call.called_at).getTime() - 30 * 60_000;
    const end = call.resolved_at ? new Date(call.resolved_at).getTime() : Math.min(Date.now(), new Date(call.deadline).getTime());
    const to = Math.max(end + 30 * 60_000, from + 60 * 60_000);
    let series: Array<{ t: number; price: number; high?: number; low?: number }> = [];
    try {
      series = await priceHistory({ kind: call.token_kind, ref: call.token_ref, poolAddress: call.pool_address }, from, Math.min(to, Date.now()));
    } catch (e) {
      console.error("[api] price history", e instanceof Error ? e.message : e);
    }
    return c.json({ call: callDto(call), series, attribution });
  });

  app.onError((err, c) => {
    console.error("[api]", err.message);
    return c.json({ error: "internal_error" }, 500);
  });

  return app;
}
