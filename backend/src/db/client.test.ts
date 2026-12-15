import { describe, expect, it } from "vitest";
import { connectionOptions } from "./client.js";

describe("connectionOptions", () => {
  it("uses no TLS for local and private-network hosts", () => {
    expect(connectionOptions("postgres://u:p@localhost:5432/db").ssl).toBeUndefined();
    expect(connectionOptions("postgres://u:p@db:5432/db").ssl).toBeUndefined();
    expect(connectionOptions("postgres://u:p@pgbouncer.abc123.flympg.net/db").ssl).toBeUndefined();
    expect(connectionOptions("postgres://u:p@callboard-db.internal:5432/db").ssl).toBeUndefined();
  });
  it("uses TLS without certificate checks for public hosts", () => {
    expect(connectionOptions("postgres://u:p@ep-x.neon.tech/db").ssl).toEqual({ rejectUnauthorized: false });
  });
  it("follows sslmode and removes it from the URL", () => {
    const r = connectionOptions("postgres://u:p@pgbouncer.abc.flympg.net/db?sslmode=require");
    expect(r.ssl).toEqual({ rejectUnauthorized: false });
    expect(r.connectionString).not.toContain("sslmode");
    expect(connectionOptions("postgres://u:p@ep-x.neon.tech/db?sslmode=disable").ssl).toBeUndefined();
  });
});
