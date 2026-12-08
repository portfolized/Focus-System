"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  ChevronDown,
  ListEnd,
  Pencil,
  Plus,
  Sun,
  Timer,
  Trash2,
  Trophy,
} from "lucide-react";
import TaskCard from "@/components/TaskCard";
import SuggestTasks from "@/components/SuggestTasks";
import PlanGoal from "@/components/PlanGoal";
import { AI_ADD_HINT, AiAddButtons } from "@/components/SpeakYourDay";
import { useAiEnabled } from "@/lib/client/ai";
import { useStore } from "@/lib/client/store";
import { useToast } from "@/lib/client/toast";
import { doneOn, goalTasks } from "@/lib/client/goals";
import { fmtDate, fmtDateShort, shiftDate } from "@/lib/shared/logic";
import type { TaskDTO } from "@/lib/shared/types";

/** One goal: add tasks to its queue, send them to a day, and see everything done for it. */
export default function GoalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const goalId = id === "none" ? null : id;
  const { data, today, createTask, editGoal, deleteGoal } = useStore();
  const toast = useToast();
  const router = useRouter();
  const [showDone, setShowDone] = useState(false);
  const [title, setTitle] = useState("");
  // null = queue, "today" = whatever today is when adding (rolls over at midnight), or a picked day.
  const [addTo, setAddTo] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const aiEnabled = useAiEnabled();

  const goal = goalId ? data.goals.find((g) => g.id === goalId) : null;
  if (goalId && !goal) {
    return (
      <div className="page">
        <div className="empty">
          <h4>This goal no longer exists</h4>
          <Link href="/goals" className="btn btn-secondary">
            <ArrowLeft /> All goals
          </Link>
        </div>
      </div>
    );
  }

  const color = goal?.color ?? "var(--text-2)";
  const tasks = goalTasks(data.tasks, goalId);
  const pct = tasks.total ? Math.round((tasks.done.length / tasks.total) * 100) : 0;

  const addDate = addTo === "today" || (addTo !== null && addTo <= today) ? today : addTo;

  const add = async () => {
    if (!title.trim() || adding) return;
    setAdding(true);
    const created = await createTask({ title: title.trim(), goalId, dueDate: addDate });
    setAdding(false);
    if (!created) return;
    setTitle("");
    toast(
      addDate === null ? "Added to the queue" : addDate === today ? "Added to today" : `Added for ${fmtDateShort(addDate)}`,
      "success",
    );
  };

  const remove = async () => {
    if (goal && (await deleteGoal(goal.id))) router.push("/goals");
  };

  return (
    <div className="page goal-page" style={{ "--goal": color } as React.CSSProperties}>
      <div className="page-top">
        <Link href="/goals" className="text-link back-link">
          ← Goals
        </Link>
        <div className="page-head">
          <h1 className="goal-title">
            <i className="goal-dot" style={{ background: color }} aria-hidden="true" />
            {goal?.title ?? "No goal"}
          </h1>
          {goal && (
            <div className="btn-row">
              <button className="btn btn-sm btn-ghost" onClick={() => editGoal(goal.id)}>
                <Pencil aria-hidden="true" /> Edit
              </button>
              <button className="btn btn-sm btn-ghost danger-text" onClick={remove}>
                <Trash2 aria-hidden="true" /> Delete
              </button>
            </div>
          )}
        </div>
        <p className="muted">
          {tasks.done.length} of {tasks.total} done · {tasks.sessions} focus session{tasks.sessions === 1 ? "" : "s"}
        </p>
        <div
          className="bar bar-xs goal-bar-progress"
          role="progressbar"
          aria-label="Goal progress"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>

      <section className="block">
        <div className="add-row">
          <div className="add-line">
            <Plus className="add-plus" aria-hidden="true" />
            <input
              type="text"
              placeholder="Add a task"
              aria-label="Add a task to this goal"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
            />
            {title.trim() && (
              <button className="btn btn-sm btn-primary" onClick={add} disabled={adding}>
                Add
              </button>
            )}
            <AiAddButtons text={title} goalId={goalId} onUsed={() => setTitle("")} />
          </div>
          {aiEnabled && title.trim() && <p className="ai-hint">{AI_ADD_HINT}</p>}
          <div className="quick-options" role="group" aria-label="Add to">
            <button
              type="button"
              className={`toggle-chip ${addDate === null ? "on" : ""}`}
              aria-pressed={addDate === null}
              onClick={() => setAddTo(null)}
            >
              <ListEnd aria-hidden="true" /> Queue
            </button>
            <button
              type="button"
              className={`toggle-chip ${addDate === today ? "on" : ""}`}
              aria-pressed={addDate === today}
              onClick={() => setAddTo("today")}
            >
              <Sun aria-hidden="true" /> Today
            </button>
            <input
              type="date"
              min={today}
              aria-label="Pick a day"
              value={addDate && addDate !== today ? addDate : ""}
              onChange={(e) => setAddTo(e.target.value || null)}
            />
          </div>
        </div>
        {goal && (
          <SuggestTasks goalId={goal.id} dueDate={null} extra={<PlanGoal goalId={goal.id} goalTitle={goal.title} />} />
        )}
      </section>

      <section className="block" aria-labelledby="scheduled-title">
        <div className="block-head">
          <h2 className="section-title" id="scheduled-title">
            Scheduled
          </h2>
          <span className="muted small">{tasks.planned.length}</span>
        </div>
        {tasks.planned.length === 0 ? (
          <p className="muted small">Nothing on a day yet.</p>
        ) : (
          <div className="rows task-list">
            {tasks.planned.map((t) => (
              <PlannedRow key={t.id} task={t} />
            ))}
          </div>
        )}
      </section>

      <section className="block" aria-labelledby="queue-title">
        <div className="block-head">
          <h2 className="section-title" id="queue-title">
            Queue
          </h2>
          <span className="muted small">{tasks.queue.length}</span>
        </div>
        {tasks.queue.length === 0 ? (
          <p className="muted small">Queue is empty. Add tasks without a day and send one to today when ready.</p>
        ) : (
          <div className="rows task-list">
            {tasks.queue.map((t) => (
              <QueueRow key={t.id} task={t} />
            ))}
          </div>
        )}
      </section>

      {tasks.done.length > 0 && (
        <section className="block">
          <button className="text-btn" onClick={() => setShowDone((s) => !s)} aria-expanded={showDone}>
            {showDone ? "Hide done" : `Show done (${tasks.done.length})`}
            <ChevronDown className={showDone ? "flip" : ""} aria-hidden="true" />
          </button>
          {showDone && <DoneList tasks={tasks.done} />}
        </section>
      )}
    </div>
  );
}

/** A queued task: tick it off, send it to today, or pick any day. */
function QueueRow({ task: t }: { task: TaskDTO }) {
  const { today, toggleComplete, scheduleTask, openTaskEditor, deleteTask } = useStore();
  const doneSubs = t.subtasks.filter((s) => s.completed).length;
  return (
    <div className="task queue-row">
      <button className="check" role="checkbox" aria-checked={false} aria-label="Mark as done" onClick={() => toggleComplete(t.id)}>
        <Check />
      </button>
      <div className="task-body">
        <button className="task-title" onClick={() => openTaskEditor(t.id)} title={t.description || undefined}>
          {t.title}
        </button>
        {t.subtasks.length > 0 && (
          <div className="task-meta">
            <span className="meta">
              {doneSubs}/{t.subtasks.length} subtasks
            </span>
          </div>
        )}
      </div>
      <div className="task-actions">
        <button className="btn btn-sm btn-ghost" onClick={() => scheduleTask(t.id, today)}>
          Today
        </button>
        <label className="icon-btn date-pick row-action" title="Schedule on a day">
          <CalendarPlus aria-hidden="true" />
          <input
            type="date"
            min={today}
            aria-label="Schedule on a day"
            onChange={(e) => e.target.value && scheduleTask(t.id, e.target.value)}
          />
        </label>
        <button className="icon-btn danger row-action" onClick={() => deleteTask(t.id)} title="Delete" aria-label="Delete task">
          <Trash2 />
        </button>
      </div>
    </div>
  );
}

function PlannedRow({ task: t }: { task: TaskDTO }) {
  const { scheduleTask } = useStore();
  return (
    <TaskCard
      task={t}
      showDate
      menuExtra={[{ label: "Back to queue", icon: <ListEnd />, run: () => scheduleTask(t.id, null) }]}
    />
  );
}

function DoneList({ tasks }: { tasks: TaskDTO[] }) {
  const { today, toggleComplete, openTaskEditor } = useStore();
  if (tasks.length === 0) {
    return (
      <div className="empty">
        <Trophy />
        <h4>Nothing done yet</h4>
        <p>Finished tasks for this goal collect here — your track record.</p>
      </div>
    );
  }
  const label = (d: string | null) =>
    d === null ? "Done" : d === today ? "Done today" : d === shiftDate(today, -1) ? "Done yesterday" : `Done ${fmtDate(d)}`;
  const groups: { day: string | null; items: TaskDTO[] }[] = [];
  for (const t of tasks) {
    const d = doneOn(t);
    const last = groups[groups.length - 1];
    if (last && last.day === d) last.items.push(t);
    else groups.push({ day: d, items: [t] });
  }
  return (
    <div className="done-groups">
      {groups.map((g) => (
        <div key={g.day ?? "none"} className="done-group">
          <div className="eyebrow done-day">{label(g.day)}</div>
          {g.items.map((t) => (
            <div key={t.id} className="done-row">
              <button className="check on" role="checkbox" aria-checked aria-label="Mark as not done" onClick={() => toggleComplete(t.id)}>
                <Check />
              </button>
              <button className="done-title" onClick={() => openTaskEditor(t.id)}>
                {t.title}
              </button>
              {t.pomodoroCount > 0 && (
                <span className="meta">
                  <Timer /> {t.pomodoroCount}
                </span>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
