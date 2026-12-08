"use client";

import { Check, Gift, Sparkles } from "lucide-react";
import { useAiEnabled } from "@/lib/client/ai";
import { sendChat } from "@/lib/client/chat";
import { useStore } from "@/lib/client/store";
import { useEscape } from "@/lib/client/escape";
import { focusMinutes, sessionsOn } from "@/lib/client/progress";
import { streakInfo } from "@/lib/shared/logic";

/** The moment after a focus session runs out; "Pick reward" continues to the break picker. */
export default function SessionDone() {
  const { data, today, sessionDone, setSessionDone, setPicker } = useStore();
  const close = () => setSessionDone(null);
  const aiEnabled = useAiEnabled();
  useEscape(close, sessionDone !== null);
  if (!sessionDone) return null;

  const sessions = sessionsOn(data, today);
  const minutes = focusMinutes(data, new Set([today]));
  // A finished session makes today an active day, even before the next sync.
  const streak = streakInfo([...data.streakDays, today], today).count;

  const pickReward = () => {
    close();
    setPicker("break");
  };

  return (
    <div className="modal-overlay session-done-overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal session-done" role="dialog" aria-modal="true" aria-labelledby="session-done-title">
        <div className="session-done-mark" aria-hidden="true">
          <Check />
        </div>
        <h2 id="session-done-title">Session done</h2>
        <p className="session-done-sub">
          {sessionDone.minutes} min on {sessionDone.taskTitle ? <strong>{sessionDone.taskTitle}</strong> : "focus"}
        </p>
        <dl className="session-done-stats">
          <div>
            <dt>Today</dt>
            <dd>
              {sessions} session{sessions === 1 ? "" : "s"}
            </dd>
          </div>
          <div>
            <dt>Focus time</dt>
            <dd>{minutes} min</dd>
          </div>
          <div>
            <dt>Streak</dt>
            <dd>{streak}-day streak</dd>
          </div>
        </dl>
        <button className="btn btn-primary btn-lg btn-block" onClick={pickReward} autoFocus>
          <Gift aria-hidden="true" /> Pick reward
        </button>
        {aiEnabled && (
          <button
            type="button"
            className="text-btn session-done-ai"
            onClick={() => {
              close();
              sendChat("Suggest a break for me");
            }}
          >
            <Sparkles aria-hidden="true" /> Ask AI for a break idea
          </button>
        )}
      </div>
    </div>
  );
}
