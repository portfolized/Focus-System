// Selectors for the digital-wellbeing data the phone reports (screen time + Reel Score).
// Pure functions over bootstrap data, shared by the Wellbeing and Stats pages.

import { shiftDate } from "@/lib/shared/logic";
import {
  REEL_PLATFORMS,
  type AppCategory,
  type BootstrapDTO,
  type GuardConfig,
  type ReelPlatform,
  type ReelStatDTO,
  type ScreenTimeDTO,
} from "@/lib/shared/types";

export const CATEGORY_LABELS: Record<AppCategory, string> = {
  social: "Social",
  video: "Video",
  messaging: "Messaging",
  games: "Games",
  browser: "Browser",
  productivity: "Productivity",
  other: "Other",
};

export const PLATFORM_COLORS: Record<ReelPlatform, string> = {
  instagram: "#E1306C",
  tiktok: "#69C9D0",
  youtube: "#FF0000",
  facebook: "#1877F2",
  snapchat: "#FFFC00",
};

export function screenMinutesOn(rows: ScreenTimeDTO[], date: string) {
  return rows.filter((r) => r.date === date).reduce((s, r) => s + r.minutes, 0);
}

export function screenMinutesByDay(rows: ScreenTimeDTO[], days: string[]) {
  return days.map((d) => screenMinutesOn(rows, d));
}

export interface AppTotal {
  packageName: string;
  label: string;
  category: AppCategory;
  minutes: number;
  opens: number;
}

/** Per-app totals over a set of days, biggest first. */
export function topApps(rows: ScreenTimeDTO[], days: Set<string>, limit = 8): AppTotal[] {
  const map = new Map<string, AppTotal>();
  for (const r of rows) {
    if (!days.has(r.date)) continue;
    const cur = map.get(r.packageName) ?? {
      packageName: r.packageName,
      label: r.appLabel || r.packageName,
      category: r.category,
      minutes: 0,
      opens: 0,
    };
    cur.minutes += r.minutes;
    cur.opens += r.opens;
    if (r.appLabel) cur.label = r.appLabel;
    map.set(r.packageName, cur);
  }
  return [...map.values()].sort((a, b) => b.minutes - a.minutes).slice(0, limit);
}

export function minutesByCategory(rows: ScreenTimeDTO[], days: Set<string>) {
  const out = new Map<AppCategory, number>();
  for (const r of rows) {
    if (!days.has(r.date)) continue;
    out.set(r.category, (out.get(r.category) ?? 0) + r.minutes);
  }
  return [...out.entries()].sort((a, b) => b[1] - a[1]);
}

export function reelsOn(rows: ReelStatDTO[], date: string) {
  const day = rows.filter((r) => r.date === date);
  return {
    watched: day.reduce((s, r) => s + r.watched, 0),
    blocked: day.reduce((s, r) => s + r.blocked, 0),
    minutes: day.reduce((s, r) => s + r.minutes, 0),
  };
}

export function reelsByPlatform(rows: ReelStatDTO[], days: Set<string>) {
  return REEL_PLATFORMS.map((p) => {
    const mine = rows.filter((r) => r.platform === p && days.has(r.date));
    return {
      platform: p,
      watched: mine.reduce((s, r) => s + r.watched, 0),
      blocked: mine.reduce((s, r) => s + r.blocked, 0),
      minutes: mine.reduce((s, r) => s + r.minutes, 0),
    };
  }).filter((r) => r.watched + r.blocked > 0);
}

/**
 * Reel Score for a day: with a budget it counts down (budget − watched, never below 0);
 * without one it is simply the number watched. `pct` is how much of the budget is used.
 */
export function reelScore(rows: ReelStatDTO[], date: string, guard: GuardConfig) {
  const { watched, blocked, minutes } = reelsOn(rows, date);
  const budget = guard.dailyReelBudget;
  const left = budget > 0 ? Math.max(0, budget - watched) : null;
  const pct = budget > 0 ? Math.min(100, Math.round((watched / budget) * 100)) : 0;
  return { watched, blocked, minutes, budget, left, pct, over: budget > 0 && watched >= budget };
}

export function fmtMinutes(m: number) {
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

export function lastDays(today: string, count: number) {
  return Array.from({ length: count }, (_, i) => shiftDate(today, i - count + 1));
}

/** Days with any report at all (so empty bars can be told apart from "phone did not report"). */
export function hasWellbeingData(data: BootstrapDTO) {
  return data.wellbeing.screenTime.length > 0 || data.wellbeing.reels.length > 0;
}

/** 0–100 composite for the day: focus minutes up, screen time and reels down. */
export function focusScore(input: { focusMinutes: number; tasksDone: number; tasksTotal: number; screenMinutes: number; reels: number }) {
  const focus = Math.min(40, Math.round((input.focusMinutes / 120) * 40));
  const tasks = input.tasksTotal ? Math.round((input.tasksDone / input.tasksTotal) * 30) : 0;
  const screen = input.screenMinutes <= 0 ? 15 : Math.max(0, 15 - Math.round((input.screenMinutes / 360) * 15));
  const reels = input.reels <= 0 ? 15 : Math.max(0, 15 - Math.round((input.reels / 60) * 15));
  return Math.max(0, Math.min(100, focus + tasks + screen + reels));
}
