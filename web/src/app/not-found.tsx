import Link from "next/link";
import { Header, Credit, bot } from "./shared";
export default function Missing() {
  return (
    <>
      <Header />
      <main className="wrap">
        <section className="notice cb-block">
          <b className="orange">?</b>
          <div>
            <h1>Record not found</h1>
            <p>
              Calls appear once they’re recorded on Solana. Check the link or
              find the caller on the leaderboard.
            </p>
          </div>
          <div className="actions">
            <Link className="cb-btn" href="/leaderboard">
              Leaderboard
            </Link>
            <a className="cb-btn paper" href={bot} target="_blank" rel="noopener noreferrer">
              Open the bot
            </a>
          </div>
        </section>
      </main>
      <Credit />
    </>
  );
}
