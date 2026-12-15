import Link from "next/link";
import type { Attribution, Call } from "@/api";
import { labels, stateOf, short } from "@/format";
import { Refresh, Retry } from "./live";

export const bot =
  "https://t.me/" + (process.env.TELEGRAM_BOT_USERNAME || "callboardy_bot");
export function Header({
  board = false,
  cluster = "devnet",
}: {
  board?: boolean;
  cluster?: string;
}) {
  return (
    <header className={board ? "home" : ""}>
      <div className="wrap top">
        <Link className="brand" href="/">
          {!board && <b className="mobile back">‹</b>}
          <span>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              strokeLinecap="square"
            >
              <path d="M4.5 12.5l5 5L19.5 7" />
            </svg>
          </span>
          Callboard
        </Link>
        <nav className="label">
          <Link href="/leaderboard" className={board ? "paper" : ""}>
            Leaderboard
          </Link>
          <Link href="/#grading">How grading works</Link>
        </nav>
        <span className="network acid label">
          <span>● Solana </span>
          {cluster}
        </span>
        {board && (
          <a
            className="cb-btn"
            href={bot}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open Callboard on Telegram"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinejoin="round"
            >
              <path d="M22 3L2 11l7 2 2 7 4-5 5 4z" />
            </svg>
            <span>Add @{bot.split("/").pop()}</span>
          </a>
        )}
      </div>
    </header>
  );
}
export function Credit({
  source,
  wallet,
  cluster = "devnet",
}: {
  source?: Attribution;
  wallet?: { address: string; url: string };
  cluster?: string;
}) {
  return (
    <footer>
      <div className="wrap label">
        <a href={source?.url ?? "https://www.coingecko.com/en/api"}>
          {(source?.text ?? "Price data by CoinGecko").replace(
            /CoinGecko$/,
            "",
          )}
          <em>CoinGecko</em>
        </a>
        <span>
          Receipts on Solana {cluster}
          {wallet && (
            <>
              {" "}
              · Agent wallet <a href={wallet.url}>{short(wallet.address)} ↗</a>
            </>
          )}
        </span>
      </div>
    </footer>
  );
}
export function Offline({ subject = "board" }: { subject?: string }) {
  return (
    <section className="notice cb-block" role="status">
      <Refresh />
      <b className="orange">!</b>
      <div>
        <h2>Can’t load the {subject} right now</h2>
        <p>
          Our server isn’t answering. Every call is still safe on Solana.
          Retrying in 30 seconds.
        </p>
      </div>
      <div className="actions">
        <Retry />
        <a
          className="cb-btn paper"
          href="https://explorer.solana.com/?cluster=devnet"
        >
          Explorer ↗
        </a>
      </div>
    </section>
  );
}
export function Unavailable({ subject }: { subject: string }) {
  return (
    <>
      <Header />
      <main className="wrap">
        <Offline subject={subject} />
      </main>
      <Credit />
    </>
  );
}
export function State({ call }: { call: Call }) {
  const state = stateOf(call);
  return <span className={"cb-sticker " + state}>{labels[state]}</span>;
}
