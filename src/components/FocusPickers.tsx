"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, CircleCheck, Circle, Gift, Pause, Play, Plus, Repeat, Smartphone, X, Zap } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { useDialogs } from "@/lib/client/dialogs";
import { useEscape } from "@/lib/client/escape";
import { breakCategoriesFor, breakLabel, breakReady, customBreaksFor, isMidPhase, randomBreak } from "@/lib/client/breaks";
import type { BreakSuggestion } from "@/lib/client/breaks";
import { requestNotificationPermission } from "@/lib/client/sound";
import { useTimer } from "@/lib/client/timer";
import { fmtDate, fmtDateShort, timeToMinutes } from "@/lib/shared/logic";
import type { TaskDTO } from "@/lib/shared/types";

/** The task the timer is working on, if it still exists. */
export function useAttachedTask() {
  const { data } = useStore();
  const id = data.focus.attachedTaskId;
  return id ? (data.tasks.find((t) => t.id === id) ?? null) : null;
}

/**
 * "Focus on this task" (task cards, main task): attaches it and opens the timer.
 * If a session is already under way on another task, ask before moving it.
 */
export function useFocusOnTask() {
  const { data, attachTask } = useStore();
  const { confirm } = useDialogs();
  const router = useRouter();
  return async (taskId: string) => {
    const f = data.focus;
    if (f.attachedTaskId !== taskId) {
      const inSession = f.mode === "work" && (f.running || isMidPhase(f)) && f.attachedTaskId !== null;
      if (inSession) {
        const ok = await confirm({
          title: "Switch the current session to this task?",
          message: "The session in progress continues on the new task.",
          confirmLabel: "Switch task",
        });
        if (!ok) return;
      }
      await attachTask(taskId);
    }
    router.push("/focus");
  };
}

/**
 * The one big timer button:
 *  focus not started → pick a task (required) · paused part-way → resume · running → pause
 *  focus finished → pick a reward break · break paused → resume.
 */
export function usePrimaryFocus() {
  const { data, focusAction, setPicker } = useStore();
  const task = useAttachedTask();
  const f = data.focus;
  const isWork = f.mode === "work";

  if (f.running) {
    return {
      label: "Pause",
      icon: Pause,
      run: () => {
        focusAction("pause");
      },
    };
  }
  if (isWork && isMidPhase(f) && task) {
    return {
      label: "Resume",
      icon: Play,
      run: () => {
        focusAction("start");
      },
    };
  }
  if (isWork) return { label: "Start", icon: Play, run: () => setPicker("task") };
  if (breakReady(f)) return { label: "Pick reward", icon: Gift, run: () => setPicker("break") };
  return { label: "Resume", icon: Play, run: () => focusAction("start") };
}

/**
 * "Just 2 minutes": starts a normal session (task picker as usual when no task is attached);
 * after 2:00 a gentle prompt asks whether to keep going.
 */
export function useStartTwoMinutes() {
  const { startFocus, setPicker, setTwoMin } = useStore();
  const task = useAttachedTask();
  return async () => {
    if (task && !task.completed) {
      requestNotificationPermission();
      const f = await startFocus(task.id);
      if (f?.running) setTwoMin("active");
      return;
    }
    setTwoMin("armed");
    setPicker("task");
  };
}

/** "Nice start. Keep going?" once two minutes of a "Just 2 minutes" session have passed. */
export function TwoMinPrompt({ dark = false }: { dark?: boolean }) {
  const { data, twoMin, setTwoMin, focusAction } = useStore();
  const { secondsLeft } = useTimer();
  const f = data.focus;
  const elapsed = f.totalSeconds - secondsLeft;
  if (twoMin !== "active" || !f.running || f.mode !== "work" || elapsed < 120) return null;

  const stop = async () => {
    setTwoMin(null);
    const paused = await focusAction("pause");
    if (paused && !paused.running) await focusAction("reset");
  };

  return (
    <div className={`two-min ${dark ? "dark" : ""}`} role="status">
      <span>Nice start. Keep going?</span>
      <span className="two-min-actions">
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setTwoMin(null)}>
          Keep going
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={stop}>
          Stop here
        </button>
      </span>
    </div>
  );
}

/** Rendered once in the app shell; shows whichever focus pop-up is open. */
export default function FocusPickers() {
  const { picker, setPicker, twoMin, setTwoMin } = useStore();
  useEscape(() => setPicker(null), picker !== null);
  // The task picker closed without starting: "Just 2 minutes" is off again.
  useEffect(() => {
    if (picker === null && twoMin === "armed") setTwoMin(null);
  }, [picker, twoMin, setTwoMin]);

  if (picker === "task" || picker === "switch") return <TaskPicker switching={picker === "switch"} />;
  if (picker === "break") return <BreakPicker />;
  return null;
}

// ------------------------------------------------------------------ task picker

function TaskPicker({ switching }: { switching: boolean }) {
  const { data, today, ui, setPicker, createTask, startFocus, attachTask, twoMin, setTwoMin } = useStore();
  const attached = useAttachedTask();
  const [selected, setSelected] = useState<string | null>(attached && !attached.completed ? attached.id : null);
  const [newTitle, setNewTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const minutes = data.user.settings.pomoWork;

  const open = data.tasks.filter((t) => !t.completed);
  const byTime = (a: TaskDTO, b: TaskDTO) =>
    Number(b.isPriority) - Number(a.isPriority) ||
    (timeToMinutes(a.startTime) ?? 9999) - (timeToMinutes(b.startTime) ?? 9999);
  const todays = open.filter((t) => t.dueDate === today).sort(byTime);
  const overdue = open.filter((t) => t.dueDate !== null && t.dueDate < today);
  const queued = open.filter((t) => t.dueDate === null);
  const upcoming = open
    .filter((t) => t.dueDate !== null && t.dueDate > today)
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));

  const go = async (taskId: string) => {
    setBusy(true);
    if (switching) {
      await attachTask(taskId);
    } else {
      requestNotificationPermission();
      const f = await startFocus(taskId);
      if (twoMin === "armed") setTwoMin(f?.running ? "active" : null);
    }
    setBusy(false);
    setPicker(null);
  };

  const addAndGo = async () => {
    if (!newTitle.trim() || busy) return;
    setBusy(true);
    const task = await createTask({ title: newTitle.trim(), goalId: ui.activeGoalId, dueDate: today });
    setBusy(false);
    if (task) await go(task.id);
  };

  const section = (title: string, list: TaskDTO[], sub?: (t: TaskDTO) => string) =>
    list.length > 0 && (
      <div className="pick-section">
        <div className="eyebrow">{title}</div>
        {list.slice(0, 30).map((t) => {
          const g = t.goalId ? data.goals.find((x) => x.id === t.goalId) : null;
          const meta = [g?.title, sub?.(t), t.startTime, t.pomodoroCount ? `${t.pomodoroCount} sessions` : null]
            .filter(Boolean)
            .join(" · ");
          const on = selected === t.id;
          return (
            <button
              key={t.id}
              className={`pick-tile ${on ? "on" : ""}`}
              onClick={() => setSelected(t.id)}
              onDoubleClick={() => go(t.id)}
              aria-pressed={on}
            >
              {on ? <CircleCheck className="pick-check" /> : <Circle className="pick-check" />}
              {g && <i className="goal-dot" style={{ background: g.color }} />}
              <span className="pick-body">
                <strong>{t.title}</strong>
                {meta && <small>{meta}</small>}
              </span>
              {t.isPriority && <Zap className="pick-zap" />}
            </button>
          );
        })}
      </div>
    );

  const empty = !todays.length && !overdue.length && !queued.length && !upcoming.length;

  return (
    <div className="modal-overlay picker-overlay" onMouseDown={(e) => e.target === e.currentTarget && setPicker(null)}>
      <div className="modal modal-lg picker" role="dialog" aria-modal="true" aria-label="Choose a task to focus on">
        <div className="modal-head">
          <div>
            <h3>{switching ? "Switch task" : "What will you focus on?"}</h3>
            <p className="muted small">One task for this {minutes}-minute session.</p>
          </div>
          <button className="icon-btn" onClick={() => setPicker(null)} aria-label="Close">
            <X />
          </button>
        </div>
        <div className="input-row">
          <input
            type="text"
            autoFocus={empty}
            placeholder="Or write a new task for today..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addAndGo()}
          />
          <button className="btn btn-secondary" onClick={addAndGo} disabled={busy || !newTitle.trim()}>
            <Plus /> Add
          </button>
        </div>
        <div className="picker-list">
          {empty && <p className="muted small">No open tasks yet — write the one you want to work on above.</p>}
          {section("Today", todays)}
          {section("Overdue", overdue, (t) => fmtDateShort(t.dueDate!))}
          {section("Goal queue", queued, () => "In queue")}
          {section("Coming up", upcoming, (t) => fmtDate(t.dueDate!))}
        </div>
        <button
          className="btn btn-primary btn-lg btn-block"
          disabled={!selected || busy}
          onClick={() => selected && go(selected)}
        >
          {switching ? (
            <>
              <Repeat /> Switch task
            </>
          ) : (
            <>
              <Play /> Start focus · {minutes} min
            </>
          )}
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ break picker

/** Suggested ideas shown before "More ideas": one from each category first, so the mix stays varied. */
const IDEAS_SHOWN = 6;

function BreakPicker() {
  const { data, setPicker, startBreak } = useStore();
  const f = data.focus;
  const st = data.user.settings;
  // A break already under way (running or paused part-way) keeps its time: only the reward changes.
  const changing = f.running || isMidPhase(f);
  const [mode, setMode] = useState<"shortBreak" | "longBreak">(f.mode === "longBreak" ? "longBreak" : "shortBreak");
  const [screenFree, setScreenFree] = useState(false);
  const [showAll, setShowAll] = useState(false);

  // Focus is running (e.g. started on the phone meanwhile): nothing to pick.
  useEffect(() => {
    if (f.mode === "work") setPicker(null);
  }, [f.mode, setPicker]);
  if (f.mode === "work") return null;

  const length = changing ? (f.mode as "shortBreak" | "longBreak") : mode;
  const mins = length === "longBreak" ? st.pomoLongBreak : st.pomoShortBreak;
  const keep = (b: BreakSuggestion) => !screenFree || !b.screen;
  const custom = customBreaksFor(st.customBreaks ?? [], length).filter(keep);
  const categories = breakCategoriesFor(length).map((c) => c.items.filter(keep));
  const ideas: BreakSuggestion[] = [];
  for (let i = 0; categories.some((c) => i < c.length); i++) {
    for (const c of categories) if (c[i]) ideas.push(c[i]);
  }
  const shown = showAll ? ideas : ideas.slice(0, IDEAS_SHOWN);

  const pick = async (activity: string | null) => {
    setPicker(null);
    await startBreak(length, activity);
  };

  const tile = (b: BreakSuggestion, i: number) => (
    <button key={`${b.title}-${i}`} className="break-tile" onClick={() => pick(breakLabel(b))}>
      <span className="break-emoji">{b.emoji}</span>
      <span>{b.title}</span>
      {b.screen && <Smartphone className="break-screen" aria-label="Uses a screen" />}
    </button>
  );

  return (
    <div className="modal-overlay picker-overlay" onMouseDown={(e) => e.target === e.currentTarget && setPicker(null)}>
      <div className="modal modal-xl picker" role="dialog" aria-modal="true" aria-label="Pick your break reward">
        <div className="modal-head">
          <div>
            <h3>{changing ? "Change your reward" : "Focus done. Pick your reward"}</h3>
            <p className="muted small">
              {changing ? "Your break keeps its time." : `${mins}-minute break.`}
            </p>
          </div>
          <button className="icon-btn" onClick={() => setPicker(null)} aria-label="Close">
            <X />
          </button>
        </div>

        {!changing && (
          <div className="break-lengths">
            {(
              [
                ["shortBreak", "Short break", st.pomoShortBreak],
                ["longBreak", "Long break", st.pomoLongBreak],
              ] as const
            ).map(([m, label, minutes]) => (
              <button key={m} className={`break-length ${mode === m ? "on" : ""}`} onClick={() => setMode(m)}>
                <strong>{label}</strong>
                <span>
                  {minutes} min{f.mode === m ? " · suggested" : ""}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="btn-row">
          <button className="btn btn-primary" onClick={() => pick(breakLabel(randomBreak(length, st.customBreaks ?? [], screenFree)))}>
            <Gift /> Surprise me
          </button>
          <button
            type="button"
            className={`toggle-chip ${screenFree ? "on" : ""}`}
            aria-pressed={screenFree}
            onClick={() => setScreenFree((v) => !v)}
          >
            Screen-free only
          </button>
          <span className="spacer" />
          <button className="btn btn-ghost" onClick={() => pick(null)}>
            Just rest
          </button>
        </div>

        <div className="picker-list">
          {custom.length > 0 && (
            <div className="pick-section">
              <div className="eyebrow">Your breaks</div>
              <div className="break-grid">{custom.map(tile)}</div>
            </div>
          )}
          {shown.length > 0 && (
            <div className="pick-section">
              <div className="eyebrow">Ideas</div>
              <div className="break-grid">{shown.map(tile)}</div>
            </div>
          )}
          {ideas.length > IDEAS_SHOWN && (
            <button className="btn btn-ghost btn-sm more-ideas" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
              {showAll ? "Fewer ideas" : "More ideas"} <ChevronDown className={showAll ? "flip" : ""} />
            </button>
          )}
          <p className="muted small">Add your own rewards in Settings.</p>
        </div>
      </div>
    </div>
  );
}
