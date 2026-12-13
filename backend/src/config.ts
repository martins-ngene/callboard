import "dotenv/config";
import { z } from "zod";

const num = (def: number) => z.coerce.number().default(def);

const schema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().min(1, "TELEGRAM_BOT_TOKEN is required"),
  ADMIN_CHAT_ID: z.string().optional().transform((v) => (v ? v : undefined)),

  COINGECKO_API_KEY: z.string().min(1, "COINGECKO_API_KEY is required"),
  COINGECKO_API_TIER: z.enum(["pro", "demo"]).default("pro"),

  LLM_PROVIDER: z.enum(["openai", "anthropic"]).default("openai"),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default("gpt-4o-mini"),

  SOLANA_CLUSTER: z.enum(["devnet", "testnet", "mainnet-beta"]).default("devnet"),
  SOLANA_RPC_URL: z.string().url().default("https://api.devnet.solana.com"),
  AGENT_SECRET_KEY: z.string().min(1, "AGENT_SECRET_KEY is required (run npm run wallet:new)"),
  LOW_BALANCE_SOL: num(0.2),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  PORT: num(8080),
  WEB_BASE_URL: z.string().url().default("http://localhost:3000"),

  GRADER_INTERVAL_SECONDS: num(60),
  MAX_CALLS_PER_USER_PER_HOUR: num(10),
  MIN_CALL_MINUTES: num(5),
  MAX_CALL_DAYS: num(90),
  LEADERBOARD_MIN_RESOLVED: num(3),
});

export type Config = z.infer<typeof schema>;

let cached: Config | undefined;

/** Reads and validates environment variables once. Throws with a readable list of problems. */
export function config(): Config {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${problems}\nSee backend/.env.example.`);
  }
  const c = parsed.data;
  if (c.LLM_PROVIDER === "anthropic" && (!c.ANTHROPIC_API_KEY || !c.ANTHROPIC_MODEL)) {
    throw new Error("LLM_PROVIDER=anthropic needs ANTHROPIC_API_KEY and ANTHROPIC_MODEL");
  }
  if (c.LLM_PROVIDER === "openai" && !c.OPENAI_API_KEY) {
    throw new Error("LLM_PROVIDER=openai needs OPENAI_API_KEY");
  }
  cached = c;
  return c;
}
