import { describe, expect, it } from "vitest";
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import { encodeMemo, parseSecretKey } from "./memo.js";

describe("memo", () => {
  it("encodes a call payload as compact JSON", () => {
    const s = encodeMemo({
      app: "callboard", v: 1, kind: "call", id: "00000000-0000-0000-0000-000000000000", by: "abcd1234abcd1234",
      tok: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", sym: "BONK", dir: "above", tgt: 0.00005, p0: 0.0000243, p0t: 1765700000, dl: 1765900000,
    });
    expect(JSON.parse(s)).toMatchObject({ app: "callboard", kind: "call", sym: "BONK" });
    expect(Buffer.byteLength(s)).toBeLessThan(560);
  });
  it("reads secret keys in base58 and JSON array form", () => {
    const kp = Keypair.generate();
    expect(parseSecretKey(bs58.encode(kp.secretKey)).publicKey.toBase58()).toBe(kp.publicKey.toBase58());
    expect(parseSecretKey(JSON.stringify(Array.from(kp.secretKey))).publicKey.toBase58()).toBe(kp.publicKey.toBase58());
  });
});
