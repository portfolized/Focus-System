"use client";

import { useEffect, useState } from "react";
import { coachLine, useAiEnabled } from "@/lib/client/ai";
import { PREF, usePref, writePref } from "@/lib/client/prefs";

interface Cached {
  key: string;
  line: string;
}

// Failed lookups this page load (out of credits, offline...): don't retry on every render.
const failed = new Set<string>();
const inflight = new Map<string, Promise<string>>();

/**
 * One AI coach sentence, cached in localStorage per [cacheKey] (the day, or the ISO week).
 * Returns status "off" when AI is not set up or the request failed: render nothing then.
 */
export function useCoach(period: "day" | "week", cacheKey: string) {
  const enabled = useAiEnabled();
  const pref = period === "day" ? PREF.coachDay : PREF.coachWeek;
  const id = `${period}:${cacheKey}`;
  const [cached] = usePref<Cached | null>(pref, null);
  const [, setTick] = useState(0);
  const hit = cached?.key === cacheKey && cached.line ? cached.line : "";

  useEffect(() => {
    if (!enabled || failed.has(id) || hit) return;
    let alive = true;
    if (!inflight.has(id)) inflight.set(id, coachLine(period));
    inflight
      .get(id)!
      .then((line) => {
        if (!line) throw new Error("empty");
        writePref(pref, { key: cacheKey, line }); // re-renders through usePref
      })
      .catch(() => {
        failed.add(id);
        if (alive) setTick((n) => n + 1);
      })
      .finally(() => inflight.delete(id));
    return () => {
      alive = false;
    };
  }, [enabled, id, pref, cacheKey, period, hit]);

  if (!enabled || failed.has(id)) return { status: "off" as const, line: "" };
  if (!hit) return { status: "loading" as const, line: "" };
  return { status: "ready" as const, line: hit };
}

/** Subtle sentence with a shimmer while it loads; nothing at all when AI is off or fails. */
export default function CoachLine({ period, cacheKey, className = "" }: { period: "day" | "week"; cacheKey: string; className?: string }) {
  const { status, line } = useCoach(period, cacheKey);
  if (status === "off") return null;
  if (status === "loading") return <span className={`coach-line skeleton ${className}`} aria-hidden="true" />;
  return <p className={`coach-line ${className}`}>{line}</p>;
}
