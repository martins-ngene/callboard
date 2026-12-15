import Link from "next/link";
import { requestTime, read, type Call, type CallerStats } from "@/api";
import {
  callerUrl,
  duration,
  labels,
  nameOf,
  shortCall,
  stateOf,
} from "@/format";
import { Header, Credit, Offline, bot, State } from "./shared";
import { Rankings } from "./rankings";
import { Refresh } from "./live";

function Ticker({ calls }: { calls: Call[] }) {
  const items = calls.slice(0, 10);
  if (!items.length) return null;
  return (
    <div className="ticker" role="region" aria-label="Latest calls">
      <div>
        {[0, 1].map((i) => (
          <div key={i} aria-hidden={i === 1}>
            {items.map((c) => (
              <Link key={c.id} tabIndex={i ? -1 : 0} href={"/calls/" + c.id}>
                {labels[stateOf(c)]} · {nameOf(c.caller)} {shortCall(c)}
              </Link>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Early({
  people,
  calls,
  min,
  now,
}: {
  people: CallerStats[];
  calls: Call[];
  min: number;
  now: number;
}) {
  return (
    <>
      <section className="warm purple">
        <b>🌱</b>
        <div>
          <h2>The board is warming up</h2>
          <p>
            Callers get ranked after <strong>{min} resolved calls</strong>, so
            one lucky call can’t top the board. Here’s who’s on the way.
          </p>
        </div>
        <a className="cb-btn paper" href={bot} target="_blank" rel="noopener noreferrer">
          Make the first calls
        </a>
      </section>
      <div className="early">
        <section>
          <h2>On their way to a rank</h2>
          {people.length === 0 && <p>Waiting for the first caller.</p>}
          {people
            .slice()
            .sort((a, b) => b.hits + b.misses - a.hits - a.misses)
            .map((p, i) => {
              const history = calls
                .filter(
                  (c) =>
                    p.username &&
                    c.caller?.username === p.username &&
                    c.status !== "open",
                )
                .reverse();
              return (
                <div
                  key={i}
                  className="cb-block progress enter"
                  style={{ animationDelay: i * 40 + "ms" }}
                >
                  <div className="split">
                    <strong>
                      {p.username ? (
                        <Link href={callerUrl(p.username)}>{nameOf(p)}</Link>
                      ) : (
                        p.displayName
                      )}
                    </strong>
                    <span className="label muted">
                      {p.hits} hits · {p.misses} misses
                    </span>
                  </div>
                  <div>
                    {Array.from({ length: Math.min(min, 30) }, (_, j) => (
                      <i
                        key={j}
                        className={
                          history[j]?.status ??
                          (j < p.hits + p.misses ? "paper" : "")
                        }
                      />
                    ))}
                    <b>
                      {p.hits + p.misses}/{min}
                    </b>
                  </div>
                </div>
              );
            })}
        </section>
        <section>
          <h2>
            <i className="live" />
            Latest calls
          </h2>
          {!calls.length && <p>No recorded calls yet.</p>}
          {calls.slice(0, 20).map((c, i) => (
            <Link
              className="latest cb-block cb-row enter"
              style={{ animationDelay: i * 40 + "ms" }}
              href={"/calls/" + c.id}
              key={c.id}
            >
              <State call={c} />
              <strong>
                {shortCall(c)} <small>· {nameOf(c.caller)}</small>
              </strong>
              <span className="label">
                {c.resolvedAt
                  ? duration(now - Date.parse(c.resolvedAt)) + " ago"
                  : Date.parse(c.deadline) > now
                    ? duration(Date.parse(c.deadline) - now) + " left"
                    : "Grading"}
              </span>
            </Link>
          ))}
        </section>
      </div>
    </>
  );
}

function Grading({ interval }: { interval?: number }) {
  const timing =
    interval === 60
      ? "every minute"
      : interval
        ? "every " + interval + " seconds"
        : "at regular intervals";
  return (
    <section id="grading">
      {[
        [
          "Call it in Telegram",
          "Mention @" +
            bot.split("/").pop() +
            " in a group. You confirm the parsed call before anything is recorded.",
        ],
        [
          "Sealed on Solana",
          "The agent signs a memo with the call, price and time. The memo is the source of truth.",
        ],
        [
          "Graded by CoinGecko",
          "Checked " +
            timing +
            ", then verified against price history. Misses stay on the record.",
        ],
      ].map(([title, text], i) => (
        <div key={title} className="cb-block desktop">
          <b>0{i + 1}</b>
          <h3>{title}</h3>
          <p>{text}</p>
        </div>
      ))}
      <details className="mobile cb-block">
        <summary>How grading works</summary>
        <p>
          Callers confirm a call in Telegram. The agent records it on Solana and
          checks CoinGecko prices {timing}. Touching the target by the deadline
          counts as a hit. Misses stay on the record.
        </p>
      </details>
    </section>
  );
}

export default async function Board() {
  const [board, all, feed, meta] = await Promise.all([
    read("leaderboard"),
    read("leaderboard?min=0"),
    read("calls?limit=100"),
    read("meta"),
  ]);
  const calls = feed?.calls ?? [],
    people = all?.callers ?? [];
  const early = board?.callers.length === 0;
  const counts =
    all && people.length < 100
      ? [
          people.reduce((n, p) => n + p.total, 0),
          people.reduce((n, p) => n + p.hits + p.misses, 0),
        ]
      : feed
        ? [
            calls.length + (calls.length === 100 ? "+" : ""),
            calls.filter((c) => c.status !== "open").length +
              (calls.length === 100 ? "+" : ""),
          ]
        : [];
  const ranked = board?.callers.length;
  const now = requestTime();
  return (
    <>
      <Header board cluster={meta?.cluster} />
      {!early && <Ticker calls={calls} />}
      <main className={"wrap board" + (early ? " warming" : "")}>
        <section className="hero">
          <div>
            {!early && <em className="label">The record nobody can edit</em>}
            <h1>
              Who <br />
              actually <br />
              <mark>called it?</mark>
            </h1>
            {!early && (
              <p>
                Calls made in Telegram. Recorded on Solana. Graded against
                CoinGecko
                {meta?.grading.intervalSeconds === 60 ? " every minute" : ""}.
                Misses stay on the board.
              </p>
            )}
          </div>
          <div className="counts">
            {["Calls", "Resolved", "Ranked"].map((label, i) => (
              <div key={label} className={["acid", "green", "paper"][i]}>
                <div className="label">{label}</div>
                <b>
                  {(i === 2 ? (ranked === 100 ? "100+" : ranked) : counts[i]) ??
                    "—"}
                </b>
              </div>
            ))}
          </div>
        </section>
        {!board ? (
          <Offline />
        ) : (
          <>
            <Refresh seconds={meta?.grading.intervalSeconds ?? 60} />
            {early ? (
              <Early
                people={people}
                calls={calls}
                min={board.minResolved}
                now={now}
              />
            ) : (
              <Rankings
                ranked={board.callers}
                calls={feed?.calls}
                min={board.minResolved}
                now={now}
              />
            )}
          </>
        )}
        <Grading interval={meta?.grading.intervalSeconds} />
      </main>
      <Credit
        source={board?.attribution ?? feed?.attribution ?? meta?.attribution}
        wallet={meta?.agentWallet}
        cluster={meta?.cluster}
      />
    </>
  );
}
