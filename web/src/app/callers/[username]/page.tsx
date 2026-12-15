import Link from "next/link";
import { notFound } from "next/navigation";
import { requestTime, read } from "@/api";
import {
  distance,
  duration,
  money,
  nameOf,
  result,
  shortCall,
  stateOf,
} from "@/format";
import { Credit, Header, State, Unavailable, bot } from "../../shared";
import { Counter, Countdown, Refresh } from "../../live";

export default async function Profile({
  params,
}: PageProps<"/callers/[username]">) {
  const { username } = await params;
  const [data, board] = await Promise.all([
    read(`callers/${encodeURIComponent(username)}`),
    read("leaderboard"),
  ]);
  if (data === null) notFound();
  if (!data) return <Unavailable subject="profile" />;
  const { caller, calls } = data;
  const rank = board?.callers.find((p) => p.username === caller.username)?.rank;
  const open = calls.filter((c) => c.status === "open"),
    history = calls.filter((c) => c.status !== "open");
  const strip = history
    .slice()
    .sort((a, b) => Date.parse(a.resolvedAt!) - Date.parse(b.resolvedAt!));
  const now = requestTime();
  const initials = (caller.username ?? caller.displayName)
    .split(/[ _-]+/)
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <>
      <Header />
      <main className="wrap profile">
        <Refresh seconds={60} />
        <div className="crumb label">
          <Link href="/leaderboard">Leaderboard</Link> / {nameOf(caller)}
        </div>
        {!caller.total ? (
          <section className="notice cb-block">
            <b className="purple">{initials}</b>
            <div>
              <h2>{nameOf(caller)} hasn’t made a call yet</h2>
              <p>
                Records start with a caller’s first confirmed call in Telegram.
              </p>
            </div>
            <a className="cb-btn purple" href={bot} target="_blank" rel="noopener noreferrer">
              Make a call in Telegram
            </a>
          </section>
        ) : (
          <>
            <section className="bio">
              <div className="identity">
                <b className="avatar green">{initials}</b>
                <div>
                  <h1>{nameOf(caller)}</h1>
                  <div className="tags">
                    {rank && (
                      <span className="cb-sticker acid">#{rank} ranked</span>
                    )}
                    <span className="cb-sticker paper">
                      {caller.displayName}
                    </span>
                    {calls.length === caller.total && (
                      <span className="cb-sticker paper desktop">
                        Since{" "}
                        {new Date(
                          calls[calls.length - 1].calledAt,
                        ).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          timeZone: "UTC",
                        })}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="strip">
                <div className="label muted">
                  Record strip{" "}
                  <span className="desktop">· oldest → newest</span>
                </div>
                <div>
                  {strip.map((c, i) => (
                    <Link
                      key={c.id}
                      aria-label={shortCall(c) + " " + c.status}
                      href={"/calls/" + c.id}
                      className={c.status}
                      style={{ animationDelay: i * 30 + "ms" }}
                    >
                      {c.status === "hit" ? "✓" : "✕"}
                    </Link>
                  ))}
                </div>
              </div>
              <div className="stats">
                <div className="green">
                  <div className="label">Hit rate</div>
                  <Counter value={caller.hitRate} />
                </div>
                <div className="cb-block">
                  <div className="label">
                    <em>🎯 Hits</em>
                  </div>
                  {caller.hits}
                </div>
                <div className="cb-block">
                  <div className="label">❌ Misses</div>
                  {caller.misses}
                </div>
              </div>
            </section>
            <section>
              <h2>
                Open calls <span>· {caller.open}</span>
              </h2>
              {open.length ? (
                <div className="opens">
                  {open.map((c) => (
                    <Link
                      key={c.id}
                      className={"cb-block active-call " + stateOf(c) + "-card"}
                      href={"/calls/" + c.id}
                    >
                      <div className="split">
                        <strong>{shortCall(c)}</strong>
                        <State call={c} />
                      </div>
                      <div className="away">
                        {money(c.lastPrice ?? c.priceAtCall)} now ·{" "}
                        {distance(c).toFixed(1)}% away
                      </div>
                      <Countdown
                        start={c.calledAt}
                        end={c.deadline}
                        now={now}
                      />
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="empty">
                  ⏳ No open calls. New calls show here with a countdown to
                  their deadline.
                </p>
              )}
            </section>
            <section>
              <h2>History</h2>
              {calls.length < caller.total && (
                <p>
                  Showing the latest {calls.length} calls across both sections.
                </p>
              )}
              {history.length ? (
                <div className="scroll">
                  <div className="history">
                    <div className="headings label muted">
                      {[
                        "Result",
                        "Call",
                        "At call",
                        "Window",
                        "Graded by",
                        "",
                      ].map((s) => (
                        <span key={s}>{s}</span>
                      ))}
                    </div>
                    {history.map((c, i) => (
                      <Link
                        href={"/calls/" + c.id}
                        key={c.id}
                        className="cb-block enter"
                        style={{ animationDelay: i * 40 + "ms" }}
                      >
                        <b className={c.status}>
                          {c.status === "hit" ? "✓" : "✕"}
                          <span className="desktop">
                            {c.status === "hit" ? "Hit" : "Missed"}
                          </span>
                        </b>
                        <span>
                          <strong
                            className={c.status === "miss" ? "strike" : ""}
                          >
                            {shortCall(c)}
                          </strong>
                        </span>
                        <span>{money(c.priceAtCall)}</span>
                        <span>
                          {duration(
                            Date.parse(c.deadline) - Date.parse(c.calledAt),
                          )}
                        </span>
                        <span>
                          <span className="mobile">
                            {c.status === "hit" ? "Hit" : "Missed"} ·{" "}
                          </span>
                          {result(c)}
                        </span>
                        <span>
                          <b className="paper">Proof ↗</b>
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="empty">
                  🎯 No results yet. The first lands when a call hits or its
                  deadline passes. Misses count too.
                </p>
              )}
            </section>
          </>
        )}
      </main>
      <Credit source={data.attribution} />
    </>
  );
}
