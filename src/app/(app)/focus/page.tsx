"use client";

import { useState } from "react";
import { Check, Gift, ListChecks, Maximize2, Music, Play, RotateCcw, Settings2, SkipForward, Square } from "lucide-react";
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
    <div className="page focus-page">
      <section className={`card focus-main ${isWork ? "" : "break"} ${focus.running ? "running" : ""}`}>
        {!isWork && (
          <div className="segmented" role="tablist" aria-label="Break length">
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
            <strong id="timer-display">{fmtClock(secondsLeft)}</strong>
            {!isWork && !unlocked && focus.breakActivity && <span className="timer-sub">{focus.breakActivity}</span>}
          </div>
        </div>

        {isWork ? (
          <div className="focus-on">
            {attached ? (
              <div className="focus-on-task">
                <button
                  className={`check check-sm ${attached.completed ? "on" : ""}`}
                  aria-label={attached.completed ? "Mark as not done" : "Mark as done"}
                  onClick={() => toggleComplete(attached.id)}
                >
                  <Check />
                </button>
                <div>
                  <strong className={attached.completed ? "struck" : ""}>{attached.title}</strong>
                  {attachedGoal && <small>{attachedGoal.title}</small>}
                </div>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => setPicker(focus.running || isMidPhase(focus) ? "switch" : "task")}
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="focus-on-task">
                <span className="muted small">No task yet</span>
                <button className="btn btn-sm btn-ghost" onClick={() => setPicker(isMidPhase(focus) ? "switch" : "task")}>
                  <ListChecks /> Pick task
                </button>
              </div>
            )}
          </div>
        ) : unlocked ? (
          <div className="focus-on">
            <div className="focus-on-task">
              <strong>Session done. Pick a reward for your break.</strong>
              <button className="btn btn-sm btn-primary" onClick={() => setPicker("break")}>
                <Gift /> Choose
              </button>
            </div>
          </div>
        ) : (
          <div className="focus-on">
            <div className="focus-on-task">
              <strong>{focus.breakActivity ?? "Just resting"}</strong>
              <button className="btn btn-sm btn-ghost" onClick={() => setPicker("break")}>
                Change
              </button>
            </div>
          </div>
        )}

        <div className="timer-controls">
          {isWork && (focus.running || isMidPhase(focus)) && (
            <button className="round-btn" onClick={reset} title="Reset" aria-label="Reset">
              <RotateCcw />
            </button>
          )}
          <button className="round-btn round-btn-lg" onClick={primary.run} title={primary.label} aria-label={primary.label}>
            <PrimaryIcon />
          </button>
          {!isWork && (
            <button
              className="round-btn"
              onClick={() => focusAction("skip")}
              title={unlocked ? "Skip break" : "End break"}
              aria-label={unlocked ? "Skip break" : "End break"}
            >
              <SkipForward />
            </button>
          )}
        </div>

        <div className="cycle-dots" title={`${doneInCycle} of ${interval} sessions until a long break`}>
          {Array.from({ length: interval }, (_, i) => (
            <i key={i} className={i < doneInCycle ? "done" : i === doneInCycle && isWork ? "current" : ""} />
          ))}
        </div>

        <button className="btn btn-ghost btn-sm" onClick={() => setOverlayOpen(true)}>
          <Maximize2 /> Fullscreen
        </button>
      </section>

      <div className="focus-side">
        <p className="focus-today">
          {sessionsToday} session{sessionsToday === 1 ? "" : "s"} · {minutesToday} min today
        </p>

        <div className="card card-compact">
          <div className="card-head">
            <h3>
              <Music /> Focus music
            </h3>
          </div>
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
          </div>
          <div className="btn-row">
            {musicPlaying ? (
              <button className="btn btn-sm btn-secondary" onClick={() => setMusicPlaying(false)}>
                <Square /> Stop
              </button>
            ) : (
              <button className="btn btn-sm btn-secondary" onClick={playMusic}>
                <Play /> Play
              </button>
            )}
          </div>
          {settings.youtubeUrl && (
            <div className="video-wrap">
              {/* The overlay plays its own copy; pause this one while it is open. */}
              <YoutubeFrame url={settings.youtubeUrl} autoplay={musicPlaying && !overlayOpen} />
            </div>
          )}
        </div>

        <FocusGuardSummary />

        <details className="card card-compact timer-settings">
          <summary>
            <Settings2 /> Timer lengths
            <span className="muted small">
              {settings.pomoWork} / {settings.pomoShortBreak} / {settings.pomoLongBreak} min
            </span>
          </summary>
          <SettingRow label="Focus (min)" field="pomoWork" max={120} />
          <SettingRow label="Short break (min)" field="pomoShortBreak" max={60} />
          <SettingRow label="Long break (min)" field="pomoLongBreak" max={60} />
          <SettingRow label="Sessions before long break" field="pomoLongInterval" max={10} />
        </details>
      </div>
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
