"use client";

import { useEffect, useState, type ReactNode } from "react";
import { formatDelta } from "@/lib/client/money";

function reducedMotion() {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Counts a number up from 0 the first time a component mounts (ease-out, ~0.7 s). Later changes
 * show at once. Skipped with prefers-reduced-motion. Only for numbers that render on the client
 * after mount (fetched data), so the server HTML never disagrees with the first client render.
 */
export function useCountUp(target: number, duration = 700) {
  const [animate] = useState(() => typeof window !== "undefined" && !reducedMotion());
  const [p, setP] = useState(animate ? 0 : 1);
  useEffect(() => {
    if (!animate) return;
    const t0 = performance.now();
    let raf = requestAnimationFrame(function step(now) {
      const k = Math.min(1, (now - t0) / duration);
      setP(k);
      if (k < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [animate, duration]);
  if (p >= 1) return target;
  const eased = 1 - Math.pow(1 - p, 3);
  return Math.round(target * eased);
}

let decimalSep: string | null = null;
function decimal() {
  if (decimalSep == null) {
    try {
      decimalSep = new Intl.NumberFormat().formatToParts(1.5).find((x) => x.type === "decimal")?.value ?? ".";
    } catch {
      decimalSep = ".";
    }
  }
  return decimalSep;
}

/** "$1,234.56" with the cents smaller, so the big number reads first. */
export function BigMoney({ text, className = "" }: { text: string; className?: string }) {
  const sep = decimal();
  const i = text.lastIndexOf(sep);
  const cents = i >= 0 ? text.slice(i + 1).match(/^\d{1,2}/)?.[0] : undefined;
  if (i < 0 || !cents) return <span className={`big-money ${className}`}>{text}</span>;
  return (
    <span className={`big-money ${className}`}>
      {text.slice(0, i)}
      <small>
        {sep}
        {cents}
      </small>
      {text.slice(i + 1 + cents.length)}
    </span>
  );
}

/**
 * A small "+12%" / "−8%" pill. `upIsGood` picks the colour: for spending, going up is the bad
 * direction (red) and down is good (green).
 */
export function DeltaPill({
  current,
  prev,
  upIsGood,
  title,
}: {
  current: number;
  prev: number;
  upIsGood: boolean;
  title?: string;
}) {
  const d = formatDelta(current, prev);
  if (!d || d === "0%" || d === "+0%") return null;
  const up = !d.startsWith("−");
  return (
    <span className={`delta-pill ${up === upIsGood ? "good" : "bad"}`} title={title}>
      {d}
    </span>
  );
}

/** A friendly empty list: an icon, one line and (optionally) one button. */
export function EmptyLine({ icon, children, action }: { icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-line">
      <span className="empty-line-icon" aria-hidden="true">
        {icon}
      </span>
      <p>{children}</p>
      {action}
    </div>
  );
}
