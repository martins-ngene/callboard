import { agentBalanceSol, agentWallet, explorerAddressUrl } from "../src/solana/memo.js";
import { config } from "../src/config.js";

const address = agentWallet().publicKey.toBase58();
console.log(`Agent wallet ${address} on ${config().SOLANA_CLUSTER}`);
console.log(`Balance: ${(await agentBalanceSol()).toFixed(4)} SOL`);
console.log(explorerAddressUrl(address));
