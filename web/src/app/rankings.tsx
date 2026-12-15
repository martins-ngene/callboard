"use client";
import { Counter } from "./live";
import { useState } from "react";
import Link from "next/link";
import type { Call, CallerStats } from "@/api";
import { callerUrl, move, nameOf, rate } from "@/format";

type Row = Pick<
  CallerStats,
  "username" | "displayName" | "hits" | "misses" | "open" | "hitRate"
> & { rank: number };
function periodRows(calls: Call[], min: number) {
  const people = new Map<string, Row>();
  for (const c of calls) {
    if (!c.caller?.username) continue;
    const key = c.caller.username;
    const row = people.get(key) ?? {
      ...c.caller,
      rank: 0,
      hits: 0,
      misses: 0,
      open: 0,
      hitRate: null,
    };
    row[
      c.status === "hit" ? "hits" : c.status === "miss" ? "misses" : "open"
    ]++;
    row.hitRate = row.hits / (row.hits + row.misses) || 0;
    people.set(key, row);
  }
  return [...people.values()]
    .filter((p) => p.hits + p.misses >= min)
    .sort(
      (a, b) =>
        (b.hitRate ?? 0) - (a.hitRate ?? 0) ||
        b.hits - a.hits ||
        b.open + b.misses - a.open - a.misses,
    )
    .map((p, i) => ({ ...p, rank: i + 1 }));
}
export function Rankings({
  ranked,
  calls,
  min,
  now,
}: {
  ranked: Row[];
  calls?: Call[];
  min: number;
  now: number;
}) {
  const [days, setDays] = useState(0);
  const start = now - days * 86400000;
  const recent = (calls ?? []).filter(
    (c) => !days || Date.parse(c.calledAt) >= start,
  );
  const incomplete =
    !calls ||
    (calls.length === 100 &&
      (!days || Date.parse(calls[99].calledAt) >= start));
  const rows = days ? periodRows(recent, min) : ranked;
  return (
    <>
      <div className="split controls">
        <div className="tabs">
          {[0, 30, 7].map((n) => (
            <button
              key={n}
              className="label"
              aria-pressed={n === days}
              onClick={() => setDays(n)}
            >
              {n ? n + " days" : "All time"}
            </button>
          ))}
        </div>
        <span className="label muted desktop">
          Ranked by hit rate · min {min} resolved
        </span>
      </div>
      {days && incomplete ? (
        <p role="status">
          The feed doesn’t cover this entire period. Choose All time for
          verified rankings.
        </p>
      ) : !rows.length ? (
        <p role="status">No public callers qualify for this period yet.</p>
      ) : (
        <div className="scroll" key={days}>
          <div className="ranks">
            <div className="rank headings label muted">
              {[
                "Rank",
                "Caller",
                "Hit rate",
                "Hits",
                "Open",
                incomplete ? "Recent hit" : "Best call",
              ].map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
            {rows.map((p, i) => {
              const wins = recent.filter(
                (c) =>
                  p.username &&
                  p.username === c.caller?.username &&
                  c.status === "hit",
              );
              const best = incomplete
                ? wins[0]
                : wins.sort(
                    (a, b) =>
                      Math.abs(b.neededMovePct) - Math.abs(a.neededMovePct),
                  )[0];
              const cells = (
                <>
                  <b
                    className={
                      "place " + (["acid", "green", "purple"][i] ?? "")
                    }
                  >
                    {String(p.rank).padStart(2, "0")}
                  </b>
                  <span className="person">
                    <strong>{nameOf(p)}</strong>
                    {p.username && <small>{p.displayName}</small>}
                  </span>
                  <span className="score">
                    <span className="meter">
                      <i
                        style={{
                          width: rate(p.hitRate),
                          animationDelay: i * 40 + "ms",
                        }}
                      />
                    </span>
                    <b><Counter value={p.hitRate} /></b>
                  </span>
                  <span className="hits">
                    {p.hits}/{p.hits + p.misses}
                    <span className="mobile"> hits</span>
                  </span>
                  <span className="pending">⏳ {p.open}</span>
                  <span className="best">
                    {best ? (
                      <span className="cb-sticker green">
                        🎯 {best.token.symbol} {move(best.neededMovePct)}
                      </span>
                    ) : (
                      "—"
                    )}
                  </span>
                </>
              );
              return (
                <div
                  className="enter"
                  key={p.rank}
                  style={{ animationDelay: i * 40 + "ms" }}
                >
                  {p.username ? (
                    <Link
                      className="rank cb-block cb-row"
                      href={callerUrl(p.username)}
                    >
                      {cells}
                    </Link>
                  ) : (
                    <div className="rank cb-block">{cells}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
