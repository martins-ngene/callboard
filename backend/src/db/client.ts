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

export function db(): pg.Pool {
  if (!pool) {
    const url = config().DATABASE_URL;
    const needsSsl = /render\.com|neon\.tech|supabase\.co|sslmode=require/.test(url);
    pool = new pg.Pool({ connectionString: url, ssl: needsSsl ? { rejectUnauthorized: false } : undefined, max: 5 });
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
