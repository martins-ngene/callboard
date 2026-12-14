import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { proof, read, requestTime } from "@/api";
import { plot } from "@/chart";
import {
  duration,
  money,
  move,
  nameOf,
  priceOf,
  rate,
  short,
  stamp,
} from "@/format";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Callboard · Solana call proof";
const ink = "#0D0D12",
  paper = "#F4F4F8",
  green = "#19FB9B",
  purple = "#A259FF",
  orange = "#FF6A3D";
const border = "4px solid " + paper;
export default async function Image({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [data, archivo, mono] = await Promise.all([
    proof((await params).id),
    readFile(join(process.cwd(), "src/fonts/archivo-latin-900-normal.woff")),
    readFile(
      join(process.cwd(), "src/fonts/jetbrains-mono-latin-800-normal.woff"),
    ),
  ]);
  const options = {
    ...size,
    fonts: [
      { name: "Archivo", data: archivo },
      { name: "Mono", data: mono },
    ],
  };
  const c = data?.call;
  if (!c)
    return new ImageResponse(
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          height: "100%",
          background: ink,
          color: green,
          fontSize: 120,
          fontFamily: "Archivo",
        }}
      >
        CALLBOARD
      </div>,
      options,
    );
  const profile = c.caller?.username
    ? await read(`callers/${encodeURIComponent(c.caller.username)}`)
    : null;
  const now = requestTime();
  const col = { open: purple, hit: green, miss: orange }[c.status];
  const p = plot(c, data.series, now);
  const title = (c.token.symbol + " " + c.direction).toUpperCase();
  const target = money(c.targetPrice);
  const sub =
    c.status === "open"
      ? "NEEDS " +
        move((c.targetPrice / priceOf(c) - 1) * 100) +
        "\n" +
        duration(Date.parse(c.deadline) - now) +
        " LEFT"
      : c.status === "hit"
        ? move(c.neededMovePct) +
          " CALLED\nLANDED IN " +
          duration(Date.parse(c.resolvedAt!) - Date.parse(c.calledAt))
        : "AT DEADLINE\n" + money(c.resolvePrice ?? priceOf(c));
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        backgroundColor: ink,
        color: paper,
        fontFamily: "Archivo",
        backgroundImage:
          "linear-gradient(90deg, #1F1F29 1px, transparent 1px), linear-gradient(#1F1F29 1px, transparent 1px)",
        backgroundSize: "60px 60px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          background: ink,
          height: 88,
          borderBottom: border,
          padding: "0 48px",
          fontSize: 34,
        }}
      >
        <svg width="66" height="66" viewBox="0 0 64 64">
          <rect x="14" y="14" width="44" height="44" fill={green} />
          <rect
            x="6"
            y="6"
            width="44"
            height="44"
            fill={purple}
            stroke={paper}
            strokeWidth="4"
          />
          <path
            d="M15 29L23 37L39 21"
            stroke={ink}
            strokeWidth="7"
            fill="none"
          />
        </svg>
        CALLBOARD
        <span style={{ marginLeft: "auto", fontFamily: "Mono", fontSize: 26 }}>
          {nameOf(c.caller).toUpperCase().slice(0, 34) +
            (profile ? " · " + rate(profile.caller.hitRate) + " HIT RATE" : "")}
        </span>
      </div>
      <div
        style={{
          display: "flex",
          padding: "40px 48px",
          height: 462,
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: Math.min(
              92,
              Math.floor(1010 / Math.max(title.length, target.length)),
            ),
            lineHeight: 0.94,
            letterSpacing: -3,
          }}
        >
          <span>{title}</span>
          <span
            style={{
              textDecoration: c.status === "miss" ? "line-through" : "none",
            }}
          >
            {target}
          </span>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              marginTop: 28,
              letterSpacing: 0,
            }}
          >
            <span
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                transform: "rotate(-4deg)",
                padding: "10px 20px",
                fontSize: 56,
                color: ink,
                background: col,
                border,
                boxShadow: "8px 8px " + paper,
              }}
            >
              <StatusIcon status={c.status} />
              {stamp[c.status].replace(/^\S+\s/, "").toUpperCase()}
            </span>
            <span
              style={{
                fontSize: 23,
                lineHeight: 1.3,
                whiteSpace: "pre",
                marginLeft: 24,
                fontFamily: "Mono",
              }}
            >
              {sub.toUpperCase()}
            </span>
          </div>
        </div>
        {data.series.length > 0 && (
          <div
            style={{
              display: "flex",
              width: 410,
              height: 310,
              background: ink,
              border,
              boxShadow: "10px 10px " + col,
            }}
          >
            <svg width="402" height="302" viewBox="0 0 402 302">
              <path
                d={"M0 " + p.target * 0.94 + "H402"}
                stroke={col}
                strokeWidth="5"
                strokeDasharray="16 12"
              />
              <polyline
                points={p.line}
                transform="scale(0.402 0.94)"
                stroke={paper}
                strokeWidth="9"
                fill="none"
              />
              <rect
                x={Math.min(372, p.mx * 0.402 - 14)}
                y={p.my * 0.94 - 14}
                width="28"
                height="28"
                fill={col}
                stroke={paper}
                strokeWidth="5"
              />
            </svg>
          </div>
        )}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "0 48px",
          height: 80,
          borderTop: border,
          background: col,
          color: ink,
          fontSize: 22,
          fontFamily: "Mono",
        }}
      >
        <span>
          RECORDED ON SOLANA{" "}
          {c.receipts.call ? " · TX " + short(c.receipts.call.signature) : ""}
        </span>
        <span>{data.attribution.text.toUpperCase()}</span>
      </div>
    </div>,
    options,
  );
}

// Drawn as SVG so the image never depends on a font that has ✓, ✕ or ⏳.
function StatusIcon({ status }: { status: "open" | "hit" | "miss" }) {
  const stroke = { stroke: "currentColor", strokeWidth: 9, strokeLinecap: "square" as const, fill: "none" };
  return (
    <svg width="48" height="48" viewBox="0 0 48 48">
      {status === "hit" && <path d="M8 25 L19 36 L40 12" {...stroke} />}
      {status === "miss" && <path d="M11 11 L37 37 M37 11 L11 37" {...stroke} />}
      {status === "open" && (
        <>
          <circle cx="24" cy="24" r="17" {...stroke} strokeWidth={6} />
          <path d="M24 14 V25 H32" {...stroke} strokeWidth={6} />
        </>
      )}
    </svg>
  );
}
