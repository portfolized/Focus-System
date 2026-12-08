"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { api, ApiClientError } from "./api";
import { safeApiPath } from "./chat";
import { invalidateFinance } from "./finance";
import { requestNotificationPermission } from "./sound";
import { useStore } from "./store";
import type { AiAction, FocusDTO, GoalDTO, XpEvent } from "@/lib/shared/types";

type ActionResponse = { goal?: GoalDTO; focus?: FocusDTO; serverTime?: number; events?: XpEvent[] };

export type RunResult = { ok: true } | { ok: false; error: string };

/** Replaces every "{goalId}" string in a request body with the goal created by the first request. */
function fillGoalId(v: unknown, goalId: string): unknown {
  if (v === "{goalId}") return goalId;
  if (Array.isArray(v)) return v.map((x) => fillGoalId(x, goalId));
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fillGoalId(x, goalId)]));
  }
  return v;
}

/**
 * Runs AI actions (chat, "Speak your day", goal plans): each action's requests go through the
 * normal API in order, then the store and the finance numbers refresh. `start_focus` starts the
 * timer and opens Focus afterwards.
 */
export function useRunAiActions() {
  const { data, refresh, applyFocus, handleEvents, focusAction, startFocus, setPicker } = useStore();
  const router = useRouter();

  const runOne = useCallback(
    async (action: AiAction): Promise<RunResult & { focus?: boolean }> => {
      if (!action.requests.every((r) => safeApiPath(r.path))) return { ok: false, error: "This action can't be run here" };
      let goalId: string | null = null;
      try {
        for (const [i, r] of action.requests.entries()) {
          const body: Record<string, unknown> | undefined = goalId && r.body ? (fillGoalId(r.body, goalId) as Record<string, unknown>) : r.body;
          const res: ActionResponse = await api<ActionResponse>(r.path, {
            method: r.method,
            body,
          });
          if (action.type === "create_goal" && i === 0) {
            if (!res.goal?.id) return { ok: false, error: "The goal could not be created" };
            goalId = res.goal.id;
          }
          if (res.focus) applyFocus(res.focus, res.serverTime);
          if (res.events?.length) handleEvents(res.events);
        }
        if (action.requests.some((r) => r.path.startsWith("/api/finance"))) invalidateFinance();
        if (action.type === "start_focus") {
          requestNotificationPermission();
          const attached = action.taskId ?? data.focus.attachedTaskId;
          if (action.taskId) {
            if (!(await startFocus(action.taskId))) return { ok: false, error: "Could not start the session" };
          } else if (attached) {
            if (!(await focusAction("start"))) return { ok: false, error: "Could not start the session" };
          } else {
            // A task is required to focus: let the user pick one.
            setPicker("task");
          }
          router.push("/focus");
          return { ok: true, focus: true };
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof ApiClientError ? err.message : "Something went wrong" };
      }
    },
    [applyFocus, handleEvents, startFocus, focusAction, setPicker, router, data.focus.attachedTaskId],
  );

  /** Runs one action and refreshes the store. */
  const run = useCallback(
    async (action: AiAction) => {
      const r = await runOne(action);
      await refresh();
      return r;
    },
    [runOne, refresh],
  );

  /** Runs several in order (stops nothing on a failure) and refreshes once at the end. */
  const runAll = useCallback(
    async (actions: AiAction[], onEach?: (id: string, r: RunResult) => void) => {
      // Focus last: it navigates away.
      const ordered = [...actions.filter((a) => a.type !== "start_focus"), ...actions.filter((a) => a.type === "start_focus")];
      const results = new Map<string, RunResult>();
      for (const a of ordered) {
        const r = await runOne(a);
        results.set(a.id, r);
        onEach?.(a.id, r);
      }
      await refresh();
      return results;
    },
    [runOne, refresh],
  );

  return { run, runAll };
}
