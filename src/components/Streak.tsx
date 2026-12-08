"use client";

import { Snowflake } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { fmtDate, shiftDate, streakInfo } from "@/lib/shared/logic";

export function useStreak() {
  const { data, today } = useStore();
  return streakInfo(data.streakDays, today);
}

/** The last 7 days as dots: done, frozen (streak freeze) or missed; today stays open until something is done. */
export function WeekDots({ className = "" }: { className?: string }) {
  const { data, today } = useStore();
  const { frozen } = useStreak();
  const done = new Set(data.streakDays);
  const frozenSet = new Set(frozen);
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(today, i - 6));
  return (
    <span className={`week-dots ${className}`} role="img" aria-label={`Last 7 days: ${days.filter((d) => done.has(d)).length} active`}>
      {days.map((d) => {
        const state = done.has(d) ? "done" : frozenSet.has(d) ? "frozen" : d === today ? "today" : "missed";
        const label = state === "done" ? "active" : state === "frozen" ? "streak freeze" : state === "today" ? "not done yet" : "missed";
        return (
          <i key={d} className={state} title={`${fmtDate(d)} · ${label}`}>
            {state === "frozen" && <Snowflake aria-hidden="true" />}
          </i>
        );
      })}
    </span>
  );
}
