"use client";

import { useRef, useState } from "react";
import { Check, Clock, ListChecks, Ellipsis, Pencil, Play, Plus, Trash2, X, Zap } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { useEscape } from "@/lib/client/escape";
import { fmtDateShort } from "@/lib/shared/logic";
import type { TaskDTO } from "@/lib/shared/types";
import { useFocusOnTask } from "./FocusPickers";

export default function TaskCard({ task: t, showDate = false }: { task: TaskDTO; showDate?: boolean }) {
  const { data, today, toggleComplete, toggleFrog, deleteTask, openTaskEditor, addSubtask, updateSubtask, deleteSubtask } =
    useStore();
  const focusOnTask = useFocusOnTask();
  const [newSub, setNewSub] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEscape(() => setMenuOpen(false), menuOpen);

  const goal = t.goalId ? data.goals.find((g) => g.id === t.goalId) : null;
  const doneSubs = t.subtasks.filter((s) => s.completed).length;
  const focused = data.focus.attachedTaskId === t.id;
  const showSubs = expanded || (t.subtasks.length > 0 && t.subtasks.length <= 3 && !t.completed);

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

  return (
    <div
      className={`task ${t.completed ? "done" : ""} ${t.isPriority && !t.completed ? "priority" : ""} ${focused && !t.completed ? "focused" : ""}`}
      style={goal ? ({ "--goal": goal.color } as React.CSSProperties) : undefined}
      data-task-id={t.id}
    >
      <button
        className={`check ${t.completed ? "on" : ""}`}
        role="checkbox"
        aria-checked={t.completed}
        aria-label={t.completed ? "Mark as not done" : "Mark as done"}
        onClick={() => toggleComplete(t.id)}
      >
        <Check />
      </button>

      <div className="task-body">
        <div className="task-title-row">
          <button className="task-title" onClick={() => openTaskEditor(t.id)}>
            {t.title}
          </button>
        </div>
        {t.description && !t.completed && <p className="task-desc">{t.description}</p>}
        <div className="task-meta">
          {t.startTime && (
            <span className="meta">
              <Clock /> {t.startTime}
              {t.endTime ? `–${t.endTime}` : ""}
            </span>
          )}
          {goal && (
            <span className="meta meta-goal">
              <i style={{ background: goal.color }} />
              {goal.title}
            </span>
          )}
          {showDate && t.dueDate && t.dueDate !== today && <span className="meta">{fmtDateShort(t.dueDate)}</span>}
          {t.dueDate === null && <span className="meta">Queue</span>}
          {t.subtasks.length > 0 && (
            <button className="meta meta-btn" onClick={() => setExpanded((e) => !e)} aria-expanded={showSubs}>
              <ListChecks />
              {doneSubs}/{t.subtasks.length}
            </button>
          )}
        </div>

        {showSubs && (
          <div className="subtasks">
            {t.subtasks.map((s) => (
              <div className="subtask" key={s.id}>
                <button
                  className={`check check-sm ${s.completed ? "on" : ""}`}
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
              <Plus />
              <input
                type="text"
                placeholder="Add a subtask"
                aria-label="Add a subtask"
                autoFocus={expanded && t.subtasks.length === 0}
                value={newSub}
                onChange={(e) => setNewSub(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submitSub()}
              />
            </div>
          </div>
        )}
      </div>

      <div className="task-actions">
        {!t.completed && (
          <button className="icon-btn focus-btn" onClick={() => focusOnTask(t.id)} title="Focus on this task" aria-label="Focus on this task">
            <Play />
          </button>
        )}
        {!t.completed && (
          <button
            className={`icon-btn ${t.isPriority ? "is-priority" : ""}`}
            onClick={() => toggleFrog(t.id)}
            title={t.isPriority ? "Unset main task" : "Make this the main task"}
            aria-label={t.isPriority ? "Unset main task" : "Make this the main task"}
            aria-pressed={t.isPriority}
          >
            <Zap />
          </button>
        )}
        <button className="icon-btn hover-action" onClick={() => openTaskEditor(t.id)} title="Edit" aria-label="Edit task">
          <Pencil />
        </button>
        <button className="icon-btn danger hover-action" onClick={() => deleteTask(t.id)} title="Delete" aria-label="Delete task">
          <Trash2 />
        </button>
        <div
          className="task-menu"
          ref={menuRef}
          onBlur={(e) => {
            if (!menuRef.current?.contains(e.relatedTarget as Node | null)) setMenuOpen(false);
          }}
        >
          <button
            className="icon-btn"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="More actions"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <Ellipsis />
          </button>
          {menuOpen && (
            <div className="menu" role="menu">
              <button role="menuitem" onClick={menuAction(() => openTaskEditor(t.id))}>
                <Pencil /> Edit
              </button>
              {!t.completed && (
                <button role="menuitem" onClick={menuAction(() => setExpanded(true))}>
                  <ListChecks /> Add subtask
                </button>
              )}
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
