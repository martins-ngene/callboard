import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import bs58 from "bs58";
import { config } from "../config.js";

/** SPL Memo program v2. */
export const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
/** Memo program limit is well above this; we keep payloads compact anyway. */
const MAX_MEMO_BYTES = 560;

let conn: Connection | undefined;
let wallet: Keypair | undefined;

export function connection(): Connection {
  conn ??= new Connection(config().SOLANA_RPC_URL, "confirmed");
  return conn;
}

/** Parses a secret key given as base58 or as a JSON byte array. */
export function parseSecretKey(s: string): Keypair {
  const t = s.trim();
  const bytes = t.startsWith("[") ? Uint8Array.from(JSON.parse(t) as number[]) : bs58.decode(t);
  return Keypair.fromSecretKey(bytes);
}

export function agentWallet(): Keypair {
  wallet ??= parseSecretKey(config().AGENT_SECRET_KEY);
  return wallet;
}

/** Version 1 payload written when a call is recorded. Short keys keep the memo small. */
export interface CallMemoV1 {
  app: "callboard";
  v: 1;
  kind: "call";
  id: string; // call id (uuid)
  by: string; // sha256(telegram user id) prefix, not the raw id
  tok: string; // coin id or mint
  sym: string;
  dir: "above" | "below";
  tgt: number;
  p0: number; // CoinGecko price at call time
  p0t: number; // unix seconds when p0 was fetched
  dl: number; // deadline, unix seconds
}

export interface ResultMemoV1 {
  app: "callboard";
  v: 1;
  kind: "result";
  id: string;
  call_tx: string;
  res: "hit" | "miss";
  px: number | null;
  at: number;
  m: string; // method
}

export function encodeMemo(payload: CallMemoV1 | ResultMemoV1): string {
  const s = JSON.stringify(payload);
  if (Buffer.byteLength(s, "utf8") > MAX_MEMO_BYTES) throw new Error("memo payload too large");
  return s;
}

/** Signs and sends a memo transaction from the agent wallet. Returns the signature. */
export async function writeMemo(payload: CallMemoV1 | ResultMemoV1): Promise<string> {
  const signer = agentWallet();
  const ix = new TransactionInstruction({
    keys: [{ pubkey: signer.publicKey, isSigner: true, isWritable: false }],
    programId: MEMO_PROGRAM_ID,
    data: Buffer.from(encodeMemo(payload), "utf8"),
  });
  const tx = new Transaction().add(ix);
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await sendAndConfirmTransaction(connection(), tx, [signer], { commitment: "confirmed" });
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export async function agentBalanceSol(): Promise<number> {
  const lamports = await connection().getBalance(agentWallet().publicKey, "confirmed");
  return lamports / LAMPORTS_PER_SOL;
}

export function explorerTxUrl(signature: string): string {
  const cluster = config().SOLANA_CLUSTER;
  const q = cluster === "mainnet-beta" ? "" : `?cluster=${cluster}`;
  return `https://explorer.solana.com/tx/${signature}${q}`;
}

export function explorerAddressUrl(address: string): string {
  const cluster = config().SOLANA_CLUSTER;
  const q = cluster === "mainnet-beta" ? "" : `?cluster=${cluster}`;
  return `https://explorer.solana.com/address/${address}${q}`;
}
