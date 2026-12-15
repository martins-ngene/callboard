"use client";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { duration } from "@/format";

export function Refresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(
      () => {
        if (!document.hidden) router.refresh();
      },
      Math.max(10, seconds) * 1000,
    );
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}

export function Retry() {
  const router = useRouter();
  return (
    <button className="cb-btn acid" onClick={() => router.refresh()}>
      Try again
    </button>
  );
}

export function Countdown({
  start,
  end,
  now,
}: {
  start: string;
  end: string;
  now: number;
}) {
  const [time, setTime] = useState(now);
  const deadline = Date.parse(end);
  const total = deadline - Date.parse(start);
  const ms = deadline - time;
  const remaining = total > 0 ? Math.max(0, Math.min(1, ms / total)) : 0;
  useEffect(() => {
    const id = setInterval(() => {
      const current = Date.now();
      setTime(current);
      if (current >= deadline) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [deadline]);

  return (
    <div className="timer label" role="timer">
      <div className="meter">
        <i style={{ width: remaining * 100 + "%" }} />
      </div>
      <svg className="countdown-ring" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" opacity="0.25" />
        <circle
          cx="12"
          cy="12"
          r="10"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={100 * (1 - remaining)}
        />
      </svg>
      {ms <= 0
        ? "Grading"
        : ms < 60000
          ? Math.ceil(ms / 1000) + "s left"
          : duration(ms) + " left"}
    </div>
  );
}

export function Counter({ value }: { value: number | null }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (
      !el ||
      value === null ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const start = performance.now();
    let id: number;
    function tick(t: number) {
      const k = Math.max(0, Math.min(1, (t - start) / 400));
      el!.textContent = Math.round(value! * 100 * (1 - (1 - k) ** 3)) + "%";
      if (k < 1) id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [value]);
  return (
    <span ref={ref}>
      {value === null ? "—" : Math.round(value * 100) + "%"}
    </span>
  );
}

export function Copy({
  text,
  label = "Copy link",
  primary = false,
}: {
  text?: string;
  label?: string;
  primary?: boolean;
}) {
  const [feedback, set] = useState("");
  const timer = useRef<number>(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text ?? location.href);
      set("✓ Copied");
    } catch {
      set("Copy failed");
    }
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => set(""), 1500);
  }
  return (
    <button
      aria-live="polite"
      className={"cb-btn " + (primary || feedback ? "" : "acid")}
      onClick={copy}
    >
      {feedback || label}
    </button>
  );
}
export function Share() {
  return (
    <button
      className="cb-btn paper"
      onClick={() =>
        window.open(
          "https://twitter.com/intent/tweet?url=" +
            encodeURIComponent(location.href),
          "_blank",
          "noopener,noreferrer",
        )
      }
    >
      Share on X
    </button>
  );
}
