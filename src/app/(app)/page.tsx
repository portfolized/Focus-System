"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Plus, Zap } from "lucide-react";
import TaskCard from "@/components/TaskCard";
import LegacyImportBanner from "@/components/LegacyImportBanner";
import SuggestTasks from "@/components/SuggestTasks";
import { tasksForDate, todayTasks, useStore } from "@/lib/client/store";
import { useToast } from "@/lib/client/toast";
import { useNow } from "@/lib/client/clock";
import { fmtDateShort, timeToMinutes } from "@/lib/shared/logic";

function greeting(hour: number) {
  if (hour < 5) return "Burning the midnight oil";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function TodayPage() {
  const { data, today, ui, setUi, updateTask } = useStore();
  const [showDone, setShowDone] = useState(false);
  // Clock-dependent greeting renders after hydration to avoid SSR mismatches.
  const minute = useNow(60_000);
  const first = data.user.name.split(/\s+/)[0];
  const hello = minute === null ? "Hello" : greeting(new Date(minute).getHours());

  const q = ui.searchQuery.trim().toLowerCase();
  const matches = (title: string) => !q || title.toLowerCase().includes(q);
  const tasks = todayTasks(data.tasks, today, null).filter((t) => matches(t.title));
  // Main task first, then timed tasks in order, then the rest.
  const openTasks = tasks
    .filter((t) => !t.completed)
    .sort(
      (a, b) =>
        Number(b.isPriority) - Number(a.isPriority) ||
        (timeToMinutes(a.startTime) ?? 9999) - (timeToMinutes(b.startTime) ?? 9999),
    );
  const doneTasks = tasks.filter((t) => t.completed);
  const overdue = data.tasks.filter(
    (t): t is typeof t & { dueDate: string } => !t.completed && t.dueDate !== null && t.dueDate < today && matches(t.title),
  );
  const allToday = tasksForDate(data.tasks, today);
  const done = allToday.filter((t) => t.completed).length;
  const total = allToday.length;
  const rate = total ? Math.round((done / total) * 100) : 0;
  const dateLabel = new Date(today + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <div className="page today-page">
      <LegacyImportBanner />

      <section className="today-head">
        <h1>
          {hello}
          {first ? `, ${first}` : ""}
        </h1>
        <p className="today-sub">
          <span>
            {dateLabel} · {total === 0 ? "Nothing planned yet" : `${done} of ${total} done`}
          </span>
          <Link href="/calendar" className="text-link" onClick={() => setUi({ selectedDate: null })}>
            Calendar
          </Link>
        </p>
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

      <section className="today-list" aria-label="Today's tasks">
        <div className="rows task-list">
          {openTasks.map((t) => (
            <TaskCard key={t.id} task={t} />
          ))}
          <QuickAdd />
        </div>
        {openTasks.length === 0 && (
          <p className="muted list-empty">
            {q ? "No matching tasks." : total ? "Everything is done." : "Your list is clear. Add one clear action."}
          </p>
        )}
        <SuggestTasks goalId={null} dueDate={today} />
      </section>

      {overdue.length > 0 && (
        <section className="block" aria-labelledby="overdue-title">
          <div className="block-head">
            <h2 className="section-title" id="overdue-title">
              Overdue
            </h2>
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => overdue.forEach((t) => updateTask(t.id, { dueDate: today }))}
            >
              Move to today
            </button>
          </div>
          <ul className="rows overdue-rows">
            {overdue.slice(0, 5).map((t) => (
              <li key={t.id}>
                <span className="row-title">{t.title}</span>
                <span className="row-end">{fmtDateShort(t.dueDate)}</span>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => updateTask(t.id, { dueDate: today })}
                  aria-label={`Move "${t.title}" to today`}
                >
                  Today
                </button>
              </li>
            ))}
            {overdue.length > 5 && <li className="muted small">+{overdue.length - 5} more</li>}
          </ul>
        </section>
      )}

      {doneTasks.length > 0 && (
        <section className="block">
          <button className="text-btn" onClick={() => setShowDone((s) => !s)} aria-expanded={showDone}>
            {showDone ? "Hide done" : `Show done (${doneTasks.length})`}
            <ChevronDown className={showDone ? "flip" : ""} aria-hidden="true" />
          </button>
          {showDone && (
            <div className="rows task-list">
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

/** "+ Add a task": Enter adds it for today. "More" shows goal, day, time and main task. */
function QuickAdd() {
  const { data, today, ui, setUi, createTask, openTaskEditor } = useStore();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [more, setMore] = useState(false);
  const [goalId, setGoalId] = useState<string>("");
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
    <div className="add-row">
      <div className="add-line">
        <Plus className="add-plus" aria-hidden="true" />
        <input
          type="text"
          placeholder="Add a task"
          aria-label="Add a task"
          id="quick-add-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && quickAdd()}
        />
        {title.trim() && (
          <button className="btn btn-sm btn-primary" onClick={quickAdd} disabled={adding}>
            Add
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setMore((m) => !m)}
          aria-expanded={more}
          aria-controls="quick-options"
        >
          More <ChevronDown className={more ? "flip" : ""} aria-hidden="true" />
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
            aria-label="Day"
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
            <Zap aria-hidden="true" /> Main task
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => openTaskEditor(null)}>
            All details…
          </button>
        </div>
      )}
    </div>
  );
}
