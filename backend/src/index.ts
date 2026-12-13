import { serve } from "@hono/node-server";
import { config } from "./config.js";
import { createApi } from "./api/server.js";
import { alertAdmin, createBot, resultNotifier } from "./bot/bot.js";
import { db, migrate } from "./db/client.js";
import { startGrader } from "./services/grader.js";
import { agentBalanceSol, agentWallet } from "./solana/memo.js";

async function main() {
  const c = config();
  await migrate();
  console.log("[db] schema ready");

  const bot = createBot();
  await bot.api.setMyCommands([
    { command: "call", description: "Make a call, e.g. /call SOL above $300 by Friday" },
    { command: "mycalls", description: "Your calls and hit rate" },
    { command: "leaderboard", description: "Top callers" },
    { command: "caller", description: "Someone's record: /caller @username" },
    { command: "help", description: "How Callboard works" },
  ]);

  const stopGrader = startGrader(c.GRADER_INTERVAL_SECONDS, resultNotifier(bot));

  // Wallet balance watch: memos stop if the agent wallet runs dry.
  const checkBalance = async () => {
    try {
      const sol = await agentBalanceSol();
      if (sol < c.LOW_BALANCE_SOL) {
        const text = `⚠️ Callboard agent wallet is low: ${sol.toFixed(4)} SOL on ${c.SOLANA_CLUSTER}. Top up ${agentWallet().publicKey.toBase58()}.`;
        console.warn(text);
        await alertAdmin(bot, text);
      }
    } catch (e) {
      console.error("[wallet] balance check failed", e instanceof Error ? e.message : e);
    }
  };
  await checkBalance();
  const balanceTimer = setInterval(checkBalance, 10 * 60_000);

  const server = serve({ fetch: createApi().fetch, port: c.PORT }, (info) => console.log(`[api] listening on :${info.port}`));

  console.log(`[agent] wallet ${agentWallet().publicKey.toBase58()} on ${c.SOLANA_CLUSTER}`);
  void bot.start({ onStart: (me) => console.log(`[bot] @${me.username} running`) });

  const shutdown = async () => {
    console.log("Shutting down…");
    stopGrader();
    clearInterval(balanceTimer);
    await bot.stop();
    server.close();
    await db().end();
    process.exit(0);
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
