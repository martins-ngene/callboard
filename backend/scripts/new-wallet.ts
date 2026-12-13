/**
 * Generates a new agent wallet and prints the secret key for AGENT_SECRET_KEY.
 * Fund it on devnet at https://faucet.solana.com (or `solana airdrop 2 <address> --url devnet`).
 */
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";

const kp = Keypair.generate();
console.log("Address:          ", kp.publicKey.toBase58());
console.log("AGENT_SECRET_KEY= ", bs58.encode(kp.secretKey));
console.log("\nPut the secret in backend/.env only. Never commit it.");
console.log("Fund it on devnet: https://faucet.solana.com");
