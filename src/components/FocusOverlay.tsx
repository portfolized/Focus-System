"use client";

import { Pause, Play, X } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { TwoMinPrompt, usePrimaryFocus } from "./FocusPickers";
import { useTimer } from "@/lib/client/timer";
import { useEscape } from "@/lib/client/escape";
import { fmtClock, focusModeLabel } from "@/lib/shared/logic";
import { QuickSounds } from "./FocusSounds";

/** The focus room: dark and calm, very large digits, the task, one control and ambient sound. */
export default function FocusOverlay() {
  const { data, overlayOpen, setOverlayOpen } = useStore();
  const { secondsLeft, progress } = useTimer();
  const primary = usePrimaryFocus();
  useEscape(() => setOverlayOpen(false), overlayOpen);
  if (!overlayOpen) return null;

  const task = data.focus.attachedTaskId ? data.tasks.find((t) => t.id === data.focus.attachedTaskId) : null;
  const isWork = data.focus.mode === "work";
  const running = data.focus.running;

  return (
    <div className={`focus-room ${isWork ? "" : "break"} ${running ? "running" : ""}`} role="dialog" aria-modal="true" aria-label="Focus room">
      <div className="room-glow" aria-hidden="true" />
      <button className="room-exit" onClick={() => setOverlayOpen(false)} aria-label="Exit focus room" title="Exit (Esc)">
        <X />
      </button>

      <div className="room-center">
        <div className="room-mode">{focusModeLabel(data.focus.mode)}</div>
        <div className="room-timer" role="timer" aria-live="off">
          {fmtClock(secondsLeft)}
        </div>
        <div className="room-bar" aria-hidden="true">
          <i style={{ width: `${progress * 100}%` }} />
        </div>
        <div className="room-task">{isWork ? (task ? task.title : "Pick a task to begin") : (data.focus.breakActivity ?? "Break time")}</div>
        <button className="room-primary" onClick={primary.run} aria-label={primary.label} title={primary.label}>
          {running ? <Pause /> : <Play />}
        </button>
        <span className="room-primary-label">{primary.label}</span>
        <TwoMinPrompt dark />
      </div>

      <div className="room-sounds">
        <QuickSounds />
      </div>
    </div>
  );
}
