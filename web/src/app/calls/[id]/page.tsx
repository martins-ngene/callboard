import Link from "next/link";
import { notFound } from "next/navigation";
import { requestTime, proof, read, type Call, type PricePoint } from "@/api";
import { plot } from "@/chart";
import {
  callerUrl,
  date,
  duration,
  headline,
  labels,
  money,
  move,
  nameOf,
  priceOf,
  rate,
  short,
  stamp,
  utc,
} from "@/format";
import { bot, Header, Credit, Unavailable } from "../../shared";
import { Copy, Countdown, Refresh, Share } from "../../live";

type Props = PageProps<"/calls/[id]">;
export async function generateMetadata({ params }: Props) {
  const data = await proof((await params).id);
  if (!data) return { title: "Call proof" };
  const c = data.call;
  return {
    title: labels[c.status] + " · " + headline(c),
    twitter: { card: "summary_large_image" },
  };
}
function Chart({
  call: c,
  series,
  now,
}: {
  call: Call;
  series: PricePoint[];
  now: number;
}) {
  if (!series.length) return null;
  const p = plot(c, series, now);
  const end = { open: "Now", hit: "Hit", miss: "Deadline" }[c.status];
  return (
    <figure className="chart">
      <figcaption className="split">
        <h2>
          {c.token.symbol} · Call → {end}
        </h2>
        <div className="label">
          <i /> Price <i /> Target <i /> {end} ·{" "}
          {money(c.resolvePrice ?? priceOf(c))}
        </div>
      </figcaption>
      <svg
        width="100%"
        height="320"
        viewBox="0 0 1000 320"
        preserveAspectRatio="none"
        role="img"
        aria-label={
          headline(c) +
          " from " +
          money(c.priceAtCall) +
          " to " +
          money(c.resolvePrice ?? priceOf(c))
        }
      >
        {c.status === "open" && (
          <>
            <rect
              x={p.until}
              width={1000 - p.until}
              height="320"
              fill="var(--cb-purple-wash)"
            />
            <path
              d={"M" + p.until + " 0V320"}
              stroke="var(--accent)"
              strokeWidth="3"
              strokeDasharray="6 6"
            />
          </>
        )}
        <path d={p.candles} stroke="var(--muted)" opacity=".65" />
        <line x1="0" x2="1000" y1={p.target} y2={p.target} className="target" />
        <polyline
          points={p.line}
          fill="none"
          pathLength="1400"
          strokeDasharray="1400"
          stroke="var(--paper)"
          strokeWidth="5"
        />
        <rect
          x={p.mx - 11}
          y={p.my - 11}
          width="22"
          height="22"
          className="marker"
        />
      </svg>
      <div className="split label muted">
        <span>Call · {date(c.calledAt)}</span>
        <span>Deadline · {date(c.deadline)}</span>
      </div>
    </figure>
  );
}

export default async function Proof({ params }: Props) {
  const { id } = await params;
  const [data, meta] = await Promise.all([proof(id), read("meta")]);
  if (data === null) notFound();
  if (!data) return <Unavailable subject="proof" />;
  const { call: c, series } = data;
  const username = c.caller?.username;
  const profile = username
    ? await read(`callers/${encodeURIComponent(username)}`)
    : null;
  const now = requestTime(),
    open = c.status === "open",
    hit = c.status === "hit";
  const current = c.resolvePrice ?? priceOf(c);
  const checked = c.resolvedAt ?? c.lastCheckedAt ?? c.priceSourceAt;
  const elapsed = duration(Date.parse(checked) - Date.parse(c.calledAt));
  const needed = move((c.targetPrice / priceOf(c) - 1) * 100);
  const stale = open && now - Date.parse(checked) > 180000;
  const method =
    c.resolveMethod === "ohlcv_confirmation"
      ? c.direction === "above"
        ? "Candle high"
        : "Candle low"
      : hit
        ? "Live price"
        : "Deadline";
  const facts = [
    [
      "Price at call",
      money(c.priceAtCall),
      "CoinGecko · " + utc(c.priceSourceAt),
    ],
    ["Target", money(c.targetPrice), move(c.neededMovePct) + " from call"],
    [
      open ? "Last price" : method,
      money(current),
      "CoinGecko · " + utc(checked),
    ],
    [
      open ? "Time left" : hit ? "Time to hit" : "Result",
      open
        ? now < Date.parse(c.deadline)
          ? duration(Date.parse(c.deadline) - now)
          : "Grading"
        : hit
          ? elapsed
          : "Missed",
      open || !hit ? date(c.deadline) : "From call to hit",
    ],
  ];
  const record = username ? (
    <Link href={callerUrl(username)}>{nameOf(c.caller)}</Link>
  ) : (
    nameOf(c.caller)
  );
  const steps = (
    <ol>
      <li>CoinGecko supplied the price when the caller confirmed.</li>
      <li>
        The agent checks live prices{" "}
        {meta
          ? "every " + meta.grading.intervalSeconds + " seconds"
          : "at regular intervals"}{" "}
        until the deadline.
      </li>
      <li>
        A price {c.direction === "above" ? "at or above" : "at or below"}{" "}
        {money(c.targetPrice)} by the deadline counts as a hit.
      </li>
      <li>
        The agent checks price history for brief touches before declaring a
        miss.
      </li>
    </ol>
  );
  return (
    <>
      <Header cluster={meta?.cluster} />
      <main className={"wrap proof " + c.status + "-proof"}>
        {open && <Refresh seconds={meta?.grading.intervalSeconds ?? 60} />}
        <div className="crumb label">
          <Link href="/leaderboard">Leaderboard</Link> / {record} / Call #
          {id.slice(0, 8)}
        </div>
        {stale && (
          <aside className="acid" role="status">
            <b className="label">⚠ Last price over 3 minutes old.</b> Last
            checked {date(checked)}. Waiting for a fresh CoinGecko price.
          </aside>
        )}
        <section className="verdict">
          <span className="mobile label">Call #{id.slice(0, 8)}</span>
          <div className="stamp">{stamp[c.status]}</div>
          <div>
            <h1>
              {record} called {c.token.symbol} {c.direction}{" "}
              <span className={c.status === "miss" ? "strike" : ""}>
                {money(c.targetPrice)}
              </span>
            </h1>
            <p>
              By {date(c.deadline)} ·{" "}
              {open
                ? "Last " + money(current) + ", needs " + needed
                : hit
                  ? "Hit at " +
                    utc(checked) +
                    ", " +
                    elapsed +
                    " after the call"
                  : "Missed · " + money(current) + " at deadline"}
            </p>
            {open && (
              <Countdown start={c.calledAt} end={c.deadline} now={now} />
            )}
          </div>
        </section>
        <blockquote className="cb-block">
          <div className="label">💬 Said in Telegram · {date(c.calledAt)}</div>“
          {c.rawText}”
        </blockquote>
        <Chart call={c} series={series} now={now} />
        <section className="facts">
          {facts.map(([label, value, note]) => (
            <div key={label} className="cb-block">
              <div className="label">{label}</div>
              <strong>{value}</strong>
              <div className="label">{note}</div>
            </div>
          ))}
        </section>
        <section className="evidence">
          <div className="cb-block receipts">
            <h2>⛓ On-chain receipt</h2>
            <p className="desktop receipt-note">
              Call summary. The memo on Solana Explorer is the source of
              truth.
            </p>
            <pre className="desktop" aria-label="Call summary">
              {JSON.stringify(
                {
                  id: c.id,
                  token: c.token.symbol,
                  direction: c.direction,
                  target: c.targetPrice,
                  priceAtCall: c.priceAtCall,
                  deadline: c.deadline,
                  status: c.status,
                },
                null,
                2,
              )}
            </pre>
            {Object.entries(c.receipts).map(
              ([key, r]) =>
                r && (
                  <div className="receipt" key={key}>
                    <b title={r.signature}>
                      {key} · {short(r.signature)}
                    </b>
                    <Copy text={r.url} />
                    <a className="cb-btn paper" href={r.url}>
                      Explorer ↗
                    </a>
                  </div>
                ),
            )}
            <div className="label muted">
              Signed by agent wallet{" "}
              {meta && (
                <a href={meta.agentWallet.url}>
                  {short(meta.agentWallet.address)}
                </a>
              )}{" "}
              · {meta?.cluster ?? "devnet"}
            </div>
          </div>
          <div className="cb-block desktop rules">
            <h2>How it was graded</h2>
            {steps}
          </div>
          <details className="mobile cb-block">
            <summary>How it was graded</summary>
            {steps}
          </details>
        </section>
        <div className="actions">
          <Copy primary label="Copy proof link" />
          <Share />
          <a className="cb-btn purple" href={bot} target="_blank" rel="noopener noreferrer">
            Make your own call
          </a>
        </div>
        {username && (
          <Link
            className="cb-btn purple mobile record-link"
            href={callerUrl(username)}
          >
            {nameOf(c.caller)}’s record{" "}
            {profile && " · " + rate(profile.caller.hitRate)}
          </Link>
        )}
      </main>
      <Credit source={data.attribution} cluster={meta?.cluster} />
    </>
  );
}
