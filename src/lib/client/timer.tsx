"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "./api";
import { useNow } from "./clock";
import { useStore } from "./store";
import { useToast } from "./toast";
import { notify, playAlarm, playChime } from "./sound";
import { breakReady } from "./breaks";
import { fmtClock, focusModeLabel } from "@/lib/shared/logic";
import type { FocusDTO, XpEvent } from "@/lib/shared/types";

interface TimerValue {
  secondsLeft: number;
  progress: number;
}

const TimerContext = createContext<TimerValue>({ secondsLeft: 0, progress: 0 });
export const useTimer = () => useContext(TimerContext);

export function FocusTimerProvider({ children }: { children: ReactNode }) {
  const { data, serverOffset, applyFocus, handleEvents, setPicker, setSessionDone, setTwoMin, refresh } = useStore();
  const toast = useToast();
  const focus = data.focus;
  const now = useNow(250, focus.running);
  const pending = useRef(false);
  const lastAdvance = useRef(0);

  const secondsLeft =
    focus.running && focus.endsAt && now !== null
      ? Math.max(0, Math.ceil((focus.endsAt - (now + serverOffset)) / 1000))
      : focus.secondsLeft;

  // Bumped to re-run the advance effect while the timer sits at 00:00.
  const [retryTick, setRetryTick] = useState(0);

  // Phase finished: ask the server to advance it (it logs the session + XP).
  // If the request fails or is throttled, try again shortly instead of sitting at 00:00.
  useEffect(() => {
    if (!focus.running || secondsLeft > 0) return;
    const wait = 3000 - (Date.now() - lastAdvance.current);
    if (pending.current || wait > 0) {
      const t = setTimeout(() => setRetryTick((n) => n + 1), Math.max(wait, 500));
      return () => clearTimeout(t);
    }
    pending.current = true;
    lastAdvance.current = Date.now();
    api<{ focus: FocusDTO; events: XpEvent[]; serverTime: number }>("/api/focus")
      .then((res) => {
        applyFocus(res.focus, res.serverTime);
        handleEvents(res.events);
      })
      .catch(() => {})
      .finally(() => {
        pending.current = false;
        setRetryTick((n) => n + 1);
      });
  }, [secondsLeft, focus, applyFocus, handleEvents, retryTick]);

  // A running phase ended (here, or on the phone): ring, then ask for the next step.
  // Phases don't run into each other: focus → pick a reward break, break → pick the next task.
  const prev = useRef(focus);
  useEffect(() => {
    const before = prev.current;
    prev.current = focus;
    if (!before.running || focus.running || focus.version === before.version) return;
    // Only ring when the phase really ran out, not when it was ended by hand (here or on the phone).
    const reachedEnd = before.endsAt !== null && before.endsAt <= Date.now() + serverOffset + 1000;
    const ring = () => (data.user.settings.alarmEnabled ? playAlarm() : playChime());
    if (before.mode === "work") setTwoMin(null);
    if (before.mode === "work" && breakReady(focus)) {
      if (reachedEnd) {
        ring();
        notify("Focus session complete", "Your break is unlocked. Pick a reward.");
        // The "Session done" moment leads on to the reward picker.
        const task = before.attachedTaskId ? data.tasks.find((t) => t.id === before.attachedTaskId) : null;
        setSessionDone({ minutes: Math.round(before.totalSeconds / 60), taskTitle: task?.title ?? null });
        refresh(); // pick up the logged session for today's totals and the streak
      } else {
        setPicker("break");
      }
    } else if (before.mode !== "work" && focus.mode === "work" && reachedEnd) {
      ring();
      notify("Break over", "Pick a task and start your next focus session.");
      toast("Break over. Ready to focus.", "info");
    }
  }, [focus, data.user.settings.alarmEnabled, data.tasks, serverOffset, toast, setPicker, setSessionDone, setTwoMin, refresh]);

  // Show the countdown in the browser tab while running.
  useEffect(() => {
    document.title = focus.running
      ? `${fmtClock(secondsLeft)} · ${focusModeLabel(focus.mode)} — Focus System`
      : breakReady(focus)
        ? "Pick your break — Focus System"
        : "Focus System";
  }, [focus, secondsLeft]);

  const progress = focus.totalSeconds > 0 ? (focus.totalSeconds - secondsLeft) / focus.totalSeconds : 0;
  const value = useMemo(() => ({ secondsLeft, progress }), [secondsLeft, progress]);
  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
}
