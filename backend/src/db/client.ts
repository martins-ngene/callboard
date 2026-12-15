import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";
import { config } from "../config.js";

// NUMERIC comes back as string by default; parse to float for prices.
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
// BIGINT (Telegram ids fit in JS numbers).
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));

let pool: pg.Pool | undefined;

/**
 * Works out TLS from the URL. An sslmode in the URL would make pg verify the server certificate,
 * which fails on hosts with self-signed certificates, so it is removed and TLS is set here instead.
 * Hosts on Fly.io's private network (.internal, .flympg.net) and localhost connect without TLS unless sslmode asks for it.
 */
export function connectionOptions(url: string): { connectionString: string; ssl: pg.PoolConfig["ssl"] } {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { connectionString: url, ssl: undefined };
  }
  const mode = parsed.searchParams.get("sslmode");
  parsed.searchParams.delete("sslmode");
  const host = parsed.hostname;
  const privateHost = /^(localhost|127\.0\.0\.1|db)$|\.internal$|\.flympg\.net$/.test(host) || parsed.searchParams.has("host");
  const wantsSsl = mode ? mode !== "disable" : !privateHost;
  return { connectionString: parsed.toString(), ssl: wantsSsl ? { rejectUnauthorized: false } : undefined };
}

export function db(): pg.Pool {
  if (!pool) {
    const { connectionString, ssl } = connectionOptions(config().DATABASE_URL);
    pool = new pg.Pool({ connectionString, ssl, max: 5 });
  }
  return pool;
}

/** Runs schema.sql. Safe to call on every start. */
export async function migrate(): Promise<void> {
  const here = dirname(fileURLToPath(import.meta.url));
  // schema.sql sits next to this file in src/, and is copied next to dist/ files by the build script.
  const candidates = [join(here, "schema.sql"), join(here, "../../src/db/schema.sql")];
  let sql: string | undefined;
  for (const p of candidates) {
    try {
      sql = readFileSync(p, "utf8");
      break;
    } catch {
      /* try next */
    }
  }
  if (!sql) throw new Error("schema.sql not found");
  await db().query(sql);
}
