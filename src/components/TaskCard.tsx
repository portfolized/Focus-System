"use client";

import { useRef, useState, type ReactNode } from "react";
import { CalendarX, Check, Ellipsis, ListChecks, Pencil, Play, Plus, Timer, Trash2, X, Zap } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { playPop } from "@/lib/client/sound";
import { prefersReducedMotion } from "@/lib/client/prefs";
import { useEscape } from "@/lib/client/escape";
import { fmtDateShort } from "@/lib/shared/logic";
import type { TaskDTO } from "@/lib/shared/types";
import { useFocusOnTask } from "./FocusPickers";

export interface TaskMenuItem {
  label: string;
  icon: ReactNode;
  run: () => void;
}

/** "09:05" → "9:05" */
function shortTime(t: string) {
  return t.replace(/^0(\d)/, "$1");
}

/**
 * One task as a plain row: round check, title, time on the right.
 * Tap the row to edit. Play and "…" (main task, edit, add subtask, delete) show on hover on
 * desktop and are always visible on touch screens.
 */
export default function TaskCard({
  task: t,
  showDate = false,
  menuExtra = [],
  next = false,
}: {
  task: TaskDTO;
  showDate?: boolean;
  menuExtra?: TaskMenuItem[];
  /** The task to do now: it gets the one visible "Start" action. */
  next?: boolean;
}) {
  const { data, today, toggleComplete, toggleFrog, deleteTask, scheduleTask, openTaskEditor, addSubtask, updateSubtask, deleteSubtask } =
    useStore();
  // A short "win" animation plays before a finished task leaves the list.
  const [completing, setCompleting] = useState(false);
  const onCheck = () => {
    if (t.completed || prefersReducedMotion()) return toggleComplete(t.id);
    if (completing) return;
    playPop();
    setCompleting(true);
    setTimeout(() => {
      setCompleting(false);
      toggleComplete(t.id, { quiet: true });
    }, 480);
  };
  const shownDone = t.completed || completing;
  const focusOnTask = useFocusOnTask();
  const [newSub, setNewSub] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEscape(() => setMenuOpen(false), menuOpen);

  const goal = t.goalId ? data.goals.find((g) => g.id === t.goalId) : null;
  const doneSubs = t.subtasks.filter((s) => s.completed).length;
  const focused = data.focus.attachedTaskId === t.id && !t.completed;
  const main = t.isPriority && !t.completed;
  const dateMeta = showDate && t.dueDate && t.dueDate !== today ? fmtDateShort(t.dueDate) : null;
  const hasMeta = !!goal || !!dateMeta || t.dueDate === null || t.subtasks.length > 0;

  const submitSub = async () => {
    if (!newSub.trim()) return;
    const title = newSub;
    setNewSub("");
    await addSubtask(t.id, title);
  };

  const menuAction = (run: () => void) => () => {
    setMenuOpen(false);
    run();
  };

  // Tapping anywhere on the row (but not on a control) opens the editor.
  const onRowClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, input, a, label, [role=menu], .subtasks")) return;
    openTaskEditor(t.id);
  };

  return (
    <div
      className={`task ${shownDone ? "done" : ""} ${completing ? "completing" : ""} ${main ? "priority" : ""} ${focused ? "focused" : ""} ${next && !shownDone ? "next" : ""}`}
      data-task-id={t.id}
      onClick={onRowClick}
    >
      <button
        className={`check ${shownDone ? "on" : ""}`}
        role="checkbox"
        aria-checked={shownDone}
        aria-label={shownDone ? "Mark as not done" : "Mark as done"}
        onClick={onCheck}
      >
        <Check />
      </button>

      <div className="task-body">
        <button className="task-title" onClick={() => openTaskEditor(t.id)} title={t.description || undefined}>
          {main && <Zap className="task-mark" aria-label="Main task" />}
          {focused && <Timer className="task-mark" aria-label="On the timer" />}
          {t.title}
        </button>
        {hasMeta && (
          <div className="task-meta">
            {goal && (
              <span className="meta meta-goal">
                <i style={{ background: goal.color }} />
                {goal.title}
              </span>
            )}
            {dateMeta && <span className="meta">{dateMeta}</span>}
            {t.dueDate === null && <span className="meta">Queue</span>}
            {t.subtasks.length > 0 && (
              <button
                className="meta meta-btn"
                onClick={() => setExpanded((e) => !e)}
                aria-expanded={expanded}
                aria-label={`Subtasks, ${doneSubs} of ${t.subtasks.length} done`}
              >
                <ListChecks />
                {doneSubs}/{t.subtasks.length}
              </button>
            )}
          </div>
        )}

        {expanded && (
          <div className="subtasks">
            {t.subtasks.map((s) => (
              <div className="subtask" key={s.id}>
                <button
                  className={`check check-sm ${s.completed ? "on" : ""}`}
                  role="checkbox"
                  aria-checked={s.completed}
                  aria-label={s.completed ? "Mark subtask as not done" : "Mark subtask as done"}
                  onClick={() => updateSubtask(t.id, s.id, { completed: !s.completed })}
                >
                  <Check />
                </button>
                <span className={s.completed ? "struck" : ""}>{s.title}</span>
                <button className="icon-btn icon-btn-xs" onClick={() => deleteSubtask(t.id, s.id)} aria-label="Delete subtask">
                  <X />
                </button>
              </div>
            ))}
            <div className="subtask-add">
              <Plus aria-hidden="true" />
              <input
                type="text"
                placeholder="Add a subtask"
                aria-label="Add a subtask"
                autoFocus={t.subtasks.length === 0}
                value={newSub}
                onChange={(e) => setNewSub(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submitSub()}
              />
            </div>
          </div>
        )}
      </div>

      {t.startTime && (
        <span className="task-time">
          {shortTime(t.startTime)}
          {t.endTime ? `–${shortTime(t.endTime)}` : ""}
        </span>
      )}

      {next && !shownDone && !focused && (
        <button className="btn btn-sm btn-primary next-start" onClick={() => focusOnTask(t.id)} title="Start a focus session on this task">
          <Play aria-hidden="true" /> Start
        </button>
      )}

      <div className="task-actions">
        {!t.completed && (
          <button
            className="icon-btn focus-btn row-action"
            onClick={() => focusOnTask(t.id)}
            title="Focus on this task"
            aria-label="Focus on this task"
          >
            <Play />
          </button>
        )}
        <div
          className={`task-menu row-action ${menuOpen ? "open" : ""}`}
          ref={menuRef}
          onBlur={(e) => {
            if (!menuRef.current?.contains(e.relatedTarget as Node | null)) setMenuOpen(false);
          }}
        >
          <button
            className="icon-btn"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="More actions"
            title="More actions"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <Ellipsis />
          </button>
          {menuOpen && (
            <div className="menu" role="menu">
              {!t.completed && (
                <button role="menuitem" onClick={menuAction(() => toggleFrog(t.id))}>
                  <Zap /> {t.isPriority ? "Unset main task" : "Make main task"}
                </button>
              )}
              <button role="menuitem" onClick={menuAction(() => openTaskEditor(t.id))}>
                <Pencil /> Edit
              </button>
              {!t.completed && (
                <button role="menuitem" onClick={menuAction(() => setExpanded(true))}>
                  <ListChecks /> Add subtask
                </button>
              )}
              {t.dueDate !== null && (
                <button role="menuitem" onClick={menuAction(() => scheduleTask(t.id, null))}>
                  <CalendarX /> Remove date
                </button>
              )}
              {menuExtra.map((m) => (
                <button key={m.label} role="menuitem" onClick={menuAction(m.run)}>
                  {m.icon} {m.label}
                </button>
              ))}
              <button role="menuitem" className="danger-text" onClick={menuAction(() => deleteTask(t.id))}>
                <Trash2 /> Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
