"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Small device-only preferences and per-day markers kept in localStorage
 * (sound on/off, the chosen focus sounds, "plan shown today", cached coach lines...).
 */
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: unknown }>();
/**
 * Values whose localStorage write failed (storage full, e.g. by the original app's data, or
 * blocked). They live in memory for this page load so the UI still updates.
 */
const unsaved = new Map<string, unknown>();

export function readPref<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  if (unsaved.has(key)) {
    const v = unsaved.get(key);
    return v === undefined || v === null ? fallback : (v as T);
  }
  try {
    const raw = localStorage.getItem(key);
    const hit = cache.get(key);
    if (hit && hit.raw === raw) return hit.value as T;
    const value = raw === null ? fallback : (JSON.parse(raw) as T);
    cache.set(key, { raw, value });
    return value;
  } catch {
    return fallback;
  }
}

export function writePref<T>(key: string, value: T) {
  try {
    if (value === undefined || value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    unsaved.delete(key);
  } catch {
    // Keep it in memory: before this, a failed write left the old value on screen (the coach
    // line stayed a shimmer forever and was fetched again on every visit).
    unsaved.set(key, value);
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = () => cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** A localStorage-backed value. Renders [fallback] on the server and during hydration. */
export function usePref<T>(key: string, fallback: T): [T, (v: T) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => readPref(key, fallback),
    () => fallback,
  );
  const set = useCallback((v: T) => writePref(key, v), [key]);
  return [value, set];
}

export const PREF = {
  /** Pop / chime sound effects (default on). */
  sfx: "fs-sfx",
  /** Local day the morning plan was shown. */
  planShown: "fs-plan-day",
  /** { date, ids } tasks picked in "Plan your day". */
  planPicks: "fs-plan-picks",
  /** Local day the "Day cleared" moment was shown. */
  dayCleared: "fs-day-cleared",
  /** { key, line } cached coach lines. */
  coachDay: "fs-coach-day",
  coachWeek: "fs-coach-week",
  /** Focus sounds mix, volume and options. */
  sounds: "fs-sounds",
} as const;

/** True when the user asked the OS for less motion. */
export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** ISO week key, e.g. "2026-W50". */
export function isoWeekKey(dateStr: string) {
  const d = new Date(dateStr + "T00:00:00");
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day + 3); // Thursday of this week
  const firstThursday = new Date(d.getFullYear(), 0, 4);
  const week = 1 + Math.round(((d.getTime() - firstThursday.getTime()) / 86400000 - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
  return `${d.getFullYear()}-W${String(week).padStart(2, "0")}`;
}
