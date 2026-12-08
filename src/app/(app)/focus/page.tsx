"use client";

import { useState } from "react";
import { Check, Maximize2, Music, Play, RotateCcw, Settings2, SkipForward, Square } from "lucide-react";
import FocusGuardSummary from "@/components/FocusGuardSummary";
import YoutubeFrame from "@/components/YoutubeFrame";
import { useAttachedTask, usePrimaryFocus } from "@/components/FocusPickers";
import { useStore, type FocusMode } from "@/lib/client/store";
import { breakReady, isMidPhase } from "@/lib/client/breaks";
import { useDialogs } from "@/lib/client/dialogs";
import { useTimer } from "@/lib/client/timer";
import { useToast } from "@/lib/client/toast";
import { fmtClock, focusModeLabel, youtubeId } from "@/lib/shared/logic";
import type { UserSettings } from "@/lib/shared/types";

const RADIUS = 118;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const BREAK_MODES: { mode: FocusMode; label: string }[] = [
  { mode: "shortBreak", label: "Short break" },
  { mode: "longBreak", label: "Long break" },
];

export default function FocusPage() {
  const { data, today, focusAction, setFocusMode, setPicker, toggleComplete, updateSettings, overlayOpen, setOverlayOpen, musicPlaying, setMusicPlaying } =
    useStore();
  const { confirm } = useDialogs();
  const primary = usePrimaryFocus();
  const { secondsLeft, progress } = useTimer();
  const toast = useToast();
  const focus = data.focus;
  const settings = data.user.settings;
  const [url, setUrl] = useState(settings.youtubeUrl);
  const [syncedUrl, setSyncedUrl] = useState(settings.youtubeUrl);
  if (syncedUrl !== settings.youtubeUrl) {
    // Saved elsewhere (e.g. the app): adopt the new value.
    setSyncedUrl(settings.youtubeUrl);
    setUrl(settings.youtubeUrl);
  }

  const attached = useAttachedTask();
  const attachedGoal = attached?.goalId ? data.goals.find((g) => g.id === attached.goalId) : null;
  const logs = data.pomoLogs.filter((l) => l.date === today);
  const sessionsToday = logs.reduce((s, l) => s + (l.sessions || 1), 0);
  const minutesToday = logs.reduce((s, l) => s + (l.minutes || (l.sessions || 1) * settings.pomoWork), 0);
  const isWork = focus.mode === "work";
  const unlocked = breakReady(focus);

  // Where we are in the cycle of work sessions before a long break.
  const interval = settings.pomoLongInterval;
  const doneInCycle = focus.sessionCount % interval;

  const saveMusic = async (silent = false) => {
    const clean = url.trim();
    if (clean && !youtubeId(clean)) {
      toast("Paste a valid YouTube link", "error");
      return false;
    }
    if (clean !== settings.youtubeUrl) {
      if (!(await updateSettings({ youtubeUrl: clean }))) return false;
    }
    if (!silent) toast("Music saved", "success");
    return true;
  };

  const playMusic = async () => {
    if ((await saveMusic(true)) && youtubeId(url)) setMusicPlaying(true);
  };

  const reset = async () => {
    const ok = await confirm({
      title: "Reset this session?",
      message: "The time spent so far will not count as a session.",
      confirmLabel: "Reset",
      danger: true,
    });
    if (!ok) return;
    await focusAction("reset");
    setMusicPlaying(false);
  };

  // Short/long can only be swapped before the break starts (not while it runs or is paused part-way).
  const canSwapBreak = !isWork && unlocked;
  const PrimaryIcon = primary.icon;

  return (
    <div className={`page focus-page ${isWork ? "" : "break"} ${focus.running ? "running" : ""}`}>
      {!isWork && (
        <div className="segmented segmented-sm" role="tablist" aria-label="Break length">
          {BREAK_MODES.map(({ mode, label }) => (
            <button
              key={mode}
              role="tab"
              aria-selected={focus.mode === mode}
              className={focus.mode === mode ? "active" : ""}
              disabled={!canSwapBreak && focus.mode !== mode}
              onClick={() => canSwapBreak && focus.mode !== mode && setFocusMode(mode)}
            >
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}

      <div className="timer">
        <svg viewBox="0 0 260 260" aria-hidden="true">
          <circle className="timer-track" cx="130" cy="130" r={RADIUS} />
          <circle
            className="timer-progress"
            cx="130"
            cy="130"
            r={RADIUS}
            stroke={isWork ? "var(--primary-ink)" : "var(--accent)"}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
          />
        </svg>
        <div className="timer-center">
          <span className="timer-mode">{focusModeLabel(focus.mode)}</span>
          <strong id="timer-display" role="timer" aria-live="off">
            {fmtClock(secondsLeft)}
          </strong>
        </div>
      </div>

      <div className="focus-task">
        {isWork ? (
          attached ? (
            <>
              <button
                className={`check check-sm ${attached.completed ? "on" : ""}`}
                role="checkbox"
                aria-checked={attached.completed}
                aria-label={attached.completed ? "Mark as not done" : "Mark as done"}
                onClick={() => toggleComplete(attached.id)}
              >
                <Check />
              </button>
              <button
                className={`focus-task-title ${attached.completed ? "struck" : ""}`}
                onClick={() => setPicker(focus.running || isMidPhase(focus) ? "switch" : "task")}
                title="Change task"
                aria-label={`${attached.title}. Change task`}
              >
                {attached.title}
                {attachedGoal && <small>{attachedGoal.title}</small>}
              </button>
            </>
          ) : (
            <button className="focus-task-title muted" onClick={() => setPicker(isMidPhase(focus) ? "switch" : "task")}>
              Pick a task
            </button>
          )
        ) : unlocked ? (
          <span className="muted">Session done. Pick a reward for your break.</span>
        ) : (
          <button className="focus-task-title" onClick={() => setPicker("break")} title="Change break" aria-label={`${focus.breakActivity ?? "Just resting"}. Change break`}>
            {focus.breakActivity ?? "Just resting"}
          </button>
        )}
      </div>

      <button className="btn btn-primary btn-lg focus-primary" onClick={primary.run}>
        <PrimaryIcon aria-hidden="true" /> {primary.label}
      </button>

      <div className="text-actions">
        {isWork && (focus.running || isMidPhase(focus)) && (
          <button className="text-btn" onClick={reset}>
            <RotateCcw aria-hidden="true" /> Reset
          </button>
        )}
        {!isWork && (
          <button className="text-btn" onClick={() => focusAction("skip")}>
            <SkipForward aria-hidden="true" /> {unlocked ? "Skip break" : "End break"}
          </button>
        )}
        <button className="text-btn" onClick={() => setOverlayOpen(true)}>
          <Maximize2 aria-hidden="true" /> Fullscreen
        </button>
      </div>

      <p className="focus-today">
        {sessionsToday} session{sessionsToday === 1 ? "" : "s"} · {minutesToday} min today
      </p>

      {musicPlaying && settings.youtubeUrl && (
        <div className="focus-music">
          <div className="video-wrap">
            {/* The overlay plays its own copy; pause this one while it is open. */}
            <YoutubeFrame url={settings.youtubeUrl} autoplay={!overlayOpen} />
          </div>
          <button className="text-btn" onClick={() => setMusicPlaying(false)}>
            <Square aria-hidden="true" /> Stop music
          </button>
        </div>
      )}

      <details className="disclosure focus-more">
        <summary>More</summary>

        <div className="sub-block">
          <h3 className="sub-title">
            <Music aria-hidden="true" /> Focus music
          </h3>
          <div className="input-row">
            <input
              type="url"
              placeholder="Paste a YouTube link"
              aria-label="YouTube link"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveMusic()}
            />
            <button className="btn btn-sm btn-secondary" onClick={() => saveMusic()}>
              Save
            </button>
            {musicPlaying ? (
              <button className="btn btn-sm btn-secondary" onClick={() => setMusicPlaying(false)}>
                <Square aria-hidden="true" /> Stop
              </button>
            ) : (
              <button className="btn btn-sm btn-secondary" onClick={playMusic}>
                <Play aria-hidden="true" /> Play
              </button>
            )}
          </div>
          {!musicPlaying && settings.youtubeUrl && (
            <div className="video-wrap">
              <YoutubeFrame url={settings.youtubeUrl} autoplay={false} />
            </div>
          )}
        </div>

        <div className="sub-block">
          <h3 className="sub-title">Focus Guard</h3>
          <FocusGuardSummary />
        </div>

        <div className="sub-block">
          <h3 className="sub-title">
            <Settings2 aria-hidden="true" /> Timer lengths
          </h3>
          <div className="cycle-line">
            <div className="cycle-dots" aria-hidden="true">
              {Array.from({ length: interval }, (_, i) => (
                <i key={i} className={i < doneInCycle ? "done" : i === doneInCycle && isWork ? "current" : ""} />
              ))}
            </div>
            <span className="muted small">
              {doneInCycle} of {interval} sessions until a long break
            </span>
          </div>
          <div className="rows">
            <SettingRow label="Focus (min)" field="pomoWork" max={120} />
            <SettingRow label="Short break (min)" field="pomoShortBreak" max={60} />
            <SettingRow label="Long break (min)" field="pomoLongBreak" max={60} />
            <SettingRow label="Sessions before long break" field="pomoLongInterval" max={10} />
          </div>
        </div>
      </details>
    </div>
  );
}

type NumericSetting = "pomoWork" | "pomoShortBreak" | "pomoLongBreak" | "pomoLongInterval";

/** Number input that saves on blur or Enter; half-typed or out-of-range values are not saved. */
function SettingRow({ label, field, max }: { label: string; field: NumericSetting; max: number }) {
  const { data, updateSettings } = useStore();
  const saved = data.user.settings[field];
  const [value, setValue] = useState(String(saved));
  const [synced, setSynced] = useState(saved);
  if (synced !== saved) {
    setSynced(saved);
    setValue(String(saved));
  }

  const commit = () => {
    const v = Number(value);
    if (!Number.isInteger(v) || v < 1 || v > max) {
      setValue(String(saved)); // invalid: show the saved value again
      return;
    }
    if (v !== saved) updateSettings({ [field]: v } as Partial<UserSettings>);
  };

  return (
    <label className="setting-row">
      <span>{label}</span>
      <input
        type="number"
        value={value}
        min={1}
        max={max}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
    </label>
  );
}
