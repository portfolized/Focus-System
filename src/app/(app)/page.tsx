"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlarmClock, ArrowRight, Check, ChevronDown, CircleCheck, Play, Plus, X, Zap } from "lucide-react";
import TaskCard from "@/components/TaskCard";
import LegacyImportBanner from "@/components/LegacyImportBanner";
import SuggestTasks from "@/components/SuggestTasks";
import { useFocusOnTask } from "@/components/FocusPickers";
import { frogTask, tasksForDate, todayTasks, useStore } from "@/lib/client/store";
import { useToast } from "@/lib/client/toast";
import { useNow } from "@/lib/client/clock";
import { fmtDateShort, shiftDate, timeToMinutes } from "@/lib/shared/logic";

function greeting(hour: number) {
  if (hour < 5) return "Burning the midnight oil";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function TodayPage() {
  const store = useStore();
  const { data, today, ui, setUi, createGoal, toggleComplete, updateTask } = store;
  const focusOnTask = useFocusOnTask();
  const [showDone, setShowDone] = useState(false);
  // Clock-dependent greeting renders after hydration to avoid SSR mismatches.
  const minute = useNow(60_000);
  const first = data.user.name.split(/\s+/)[0];
  const hello = minute === null ? "Hello" : greeting(new Date(minute).getHours());

  let tasks = todayTasks(data.tasks, today, ui.activeGoalId);
  if (ui.searchQuery) {
    const q = ui.searchQuery.toLowerCase();
    tasks = tasks.filter((t) => t.title.toLowerCase().includes(q));
  }
  // Main task first, then timed tasks in order, then the rest.
  const openTasks = tasks
    .filter((t) => !t.completed)
    .sort(
      (a, b) =>
        Number(b.isPriority) - Number(a.isPriority) ||
        (timeToMinutes(a.startTime) ?? 9999) - (timeToMinutes(b.startTime) ?? 9999),
    );
  const doneTasks = tasks.filter((t) => t.completed);
  const overdue = data.tasks.filter((t): t is typeof t & { dueDate: string } => !t.completed && t.dueDate !== null && t.dueDate < today);
  const allToday = tasksForDate(data.tasks, today);
  const done = allToday.filter((t) => t.completed).length;
  const total = allToday.length;
  const rate = total ? Math.round((done / total) * 100) : 0;
  const frog = frogTask(data.tasks, today);
  const dateLabel = new Date(today + "T00:00:00").toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="page">
      <LegacyImportBanner />

      <section className="today-head">
        <h1>
          {hello}
          {first ? `, ${first}` : ""}
        </h1>
        <div className="today-sub">
          <span>{dateLabel}</span>
          <span>{total === 0 ? "Nothing planned yet" : `${done} of ${total} done`}</span>
        </div>
        <div
          className="bar bar-xs"
          role="progressbar"
          aria-label="Done today"
          aria-valuenow={rate}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ width: `${rate}%` }} />
        </div>
      </section>

      {frog && (
        <section className="card spotlight">
          <Zap className="spotlight-icon" />
          <div className="spotlight-body">
            <div className="eyebrow">Main task</div>
            <h2>{frog.title}</h2>
          </div>
          <div className="spotlight-actions">
            <button className="btn btn-primary" onClick={() => focusOnTask(frog.id)}>
              <Play /> Focus
            </button>
            <button className="btn btn-secondary" onClick={() => toggleComplete(frog.id)}>
              <Check /> Done
            </button>
            <button className="icon-btn" onClick={store.clearFrog} title="Unset main task" aria-label="Unset main task">
              <X />
            </button>
          </div>
        </section>
      )}

      <QuickAdd />
      <SuggestTasks goalId={null} dueDate={today} />

      <WeekStrip />

      <section className="goal-bar">
        <button
          className={`pill ${ui.activeGoalId === null ? "active" : ""}`}
          onClick={() => setUi({ activeGoalId: null })}
        >
          All tasks
        </button>
        {data.goals.map((g) => {
          const sel = ui.activeGoalId === g.id;
          return (
            <button
              key={g.id}
              className={`pill pill-goal ${sel ? "active" : ""}`}
              style={{ "--goal": g.color } as React.CSSProperties}
              onClick={() => setUi({ activeGoalId: sel ? null : g.id })}
              aria-pressed={sel}
            >
              <i />
              {g.title}
            </button>
          );
        })}
        <button className="pill pill-add" onClick={createGoal} aria-label="New goal">
          <Plus /> Goal
        </button>
      </section>

      {overdue.length > 0 && !ui.searchQuery && (
        <section className="card overdue">
          <div className="card-head">
            <h3>
              <AlarmClock /> Overdue
            </h3>
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => overdue.forEach((t) => updateTask(t.id, { dueDate: today }))}
            >
              Move all to today <ArrowRight />
            </button>
          </div>
          <ul className="overdue-list">
            {overdue.slice(0, 5).map((t) => (
              <li key={t.id}>
                <span>{t.title}</span>
                <em>{fmtDateShort(t.dueDate)}</em>
                <button className="btn btn-sm btn-secondary" onClick={() => updateTask(t.id, { dueDate: today })}>
                  Today
                </button>
              </li>
            ))}
            {overdue.length > 5 && <li className="muted">+{overdue.length - 5} more</li>}
          </ul>
        </section>
      )}

      <section>
        <div className="section-head">
          <h3>Up next</h3>
          <span className="muted">{openTasks.length} open</span>
        </div>
        <div className="task-list">
          {openTasks.length === 0 ? (
            <div className="empty">
              <CircleCheck />
              <h4>{ui.searchQuery ? "No matching tasks" : total ? "Everything is done" : "Your list is clear"}</h4>
              <p>{ui.searchQuery ? "Try a different search." : "Add one clear action above."}</p>
            </div>
          ) : (
            openTasks.map((t) => <TaskCard key={t.id} task={t} />)
          )}
        </div>
      </section>

      {doneTasks.length > 0 && (
        <section>
          <button className="section-head section-toggle" onClick={() => setShowDone((s) => !s)} aria-expanded={showDone}>
            <h3>Completed</h3>
            <span className="muted">{doneTasks.length}</span>
            <ChevronDown className={showDone ? "flip" : ""} />
          </button>
          {showDone && (
            <div className="task-list">
              {doneTasks.map((t) => (
                <TaskCard key={t.id} task={t} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function QuickAdd() {
  const { data, today, ui, setUi, createTask } = useStore();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [more, setMore] = useState(false);
  const [goalId, setGoalId] = useState<string>(ui.activeGoalId ?? "");
  const [time, setTime] = useState("");
  // A day the user picked; otherwise always "today" (so it rolls over at midnight).
  const [picked, setPicked] = useState<string | null>(ui.selectedDate && ui.selectedDate > today ? ui.selectedDate : null);
  const [priority, setPriority] = useState(false);
  const [adding, setAdding] = useState(false);
  const date = picked && picked >= today ? picked : today;

  const quickAdd = async () => {
    if (!title.trim() || adding) return;
    const dueDate = date;
    if (time && dueDate === today) {
      const now = new Date();
      if ((timeToMinutes(time) ?? 0) <= now.getHours() * 60 + now.getMinutes()) {
        return toast("Cannot schedule a past time for today", "error");
      }
    }
    setAdding(true);
    const created = await createTask({
      title: title.trim(),
      goalId: goalId || null,
      dueDate,
      startTime: time || null,
      isPriority: priority,
    });
    setAdding(false);
    if (created) {
      setTitle("");
      setTime("");
      setPriority(false);
      toast(dueDate === today ? "Task added" : `Task added for ${fmtDateShort(dueDate)}`, "success");
    }
  };

  return (
    <section className="card quick-add">
      <div className="quick-row">
        <Plus className="quick-plus" />
        <input
          type="text"
          placeholder="Add a task"
          aria-label="New task title"
          id="quick-add-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && quickAdd()}
        />
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setMore((m) => !m)}
          aria-expanded={more}
          aria-controls="quick-options"
        >
          More <ChevronDown className={more ? "flip" : ""} />
        </button>
        <button className="btn btn-primary" onClick={quickAdd} disabled={adding || !title.trim()}>
          Add
        </button>
      </div>
      {more && (
        <div className="quick-options" id="quick-options">
          <select value={goalId} onChange={(e) => setGoalId(e.target.value)} aria-label="Goal">
            <option value="">No goal</option>
            {data.goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={date}
            min={today}
            aria-label="Due date"
            onChange={(e) => {
              const v = e.target.value || null;
              setPicked(v);
              setUi({ selectedDate: v });
            }}
          />
          <input type="time" value={time} aria-label="Start time" onChange={(e) => setTime(e.target.value)} />
          <button
            type="button"
            className={`toggle-chip ${priority ? "on" : ""}`}
            onClick={() => setPriority((p) => !p)}
            aria-pressed={priority}
          >
            <Zap /> Main task
          </button>
        </div>
      )}
    </section>
  );
}

function WeekStrip() {
  const { data, today, setUi } = useStore();
  const router = useRouter();
  return (
    <section className="week">
      {Array.from({ length: 7 }, (_, i) => {
        const ds = shiftDate(today, i);
        const d = new Date(ds + "T00:00:00");
        const list = tasksForDate(data.tasks, ds);
        const dayDone = list.filter((t) => t.completed).length;
        const dayRate = list.length ? Math.round((dayDone / list.length) * 100) : 0;
        return (
          <button
            key={ds}
            className={`week-day ${ds === today ? "today" : ""}`}
            onClick={() => {
              setUi({ selectedDate: ds === today ? null : ds, calendarMonth: d.getMonth(), calendarYear: d.getFullYear() });
              router.push("/calendar");
            }}
            title={`${list.length} task${list.length === 1 ? "" : "s"} · open calendar`}
          >
            <span>{i === 0 ? "Today" : d.toLocaleDateString("en-US", { weekday: "short" })}</span>
            <strong>{d.getDate()}</strong>
            <div className="bar bar-xs">
              <i style={{ width: `${dayRate}%` }} />
            </div>
            <em>{list.length ? `${dayDone}/${list.length}` : "—"}</em>
          </button>
        );
      })}
    </section>
  );
}
