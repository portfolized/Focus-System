"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import type { Eisenhower } from "@/lib/shared/types";

/**
 * Claude-powered helpers served by the backend (/api/ai, Claude Haiku 5.5).
 * The buttons only show when the server has an ANTHROPIC_API_KEY.
 */

export interface TaskSuggestion {
  title: string;
  sessions: number;
  eisenhower: Exclude<Eisenhower, null>;
}

let status: Promise<boolean> | null = null;

function loadStatus() {
  status ??= api<{ enabled: boolean }>("/api/ai")
    .then((r) => !!r.enabled)
    .catch(() => {
      status = null; // retry next time (offline, old server)
      return false;
    });
  return status;
}

/** True once the server confirms AI suggestions are set up. */
export function useAiEnabled() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let alive = true;
    loadStatus().then((v) => alive && setEnabled(v));
    return () => {
      alive = false;
    };
  }, []);
  return enabled;
}

export async function suggestTasks(goalId: string | null, hint = "") {
  const r = await api<{ suggestions: TaskSuggestion[] }>("/api/ai/suggest-tasks", {
    method: "POST",
    body: { goalId, hint },
  });
  return r.suggestions;
}

export async function suggestSteps(title: string, notes: string, existing: string[]) {
  const r = await api<{ steps: string[] }>("/api/ai/breakdown", { method: "POST", body: { title, notes, existing } });
  return r.steps;
}

export interface DayPlan {
  picks: { taskId: string; why: string }[];
  newTasks: { title: string; why: string }[];
}

export async function planDay(note: string) {
  return api<DayPlan>("/api/ai/plan-day", { method: "POST", body: { note: note.trim() || undefined } });
}

/** One coach sentence for today or the past week. */
export async function coachLine(period: "day" | "week") {
  const r = await api<{ line: string }>(`/api/ai/coach?period=${period}`);
  return (r.line ?? "").trim();
}
