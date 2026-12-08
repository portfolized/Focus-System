"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronDown, CircleAlert, ListChecks, Plus, Trash2, Zap } from "lucide-react";
import TaskCard from "@/components/TaskCard";
import LegacyImportBanner from "@/components/LegacyImportBanner";
import SuggestTasks from "@/components/SuggestTasks";
import CoachLine from "@/components/CoachLine";
import TalkToAi from "@/components/TalkToAi";
import { AI_ADD_HINT, AiAddButtons, SpeakDayCard } from "@/components/SpeakYourDay";
import { useAiEnabled } from "@/lib/client/ai";
import PlanDay, { planCandidates, type DayPicks } from "@/components/PlanDay";
import { useStreak, WeekDots } from "@/components/Streak";
import { tasksForDate, todayTasks, useStore } from "@/lib/client/store";
import { useToast } from "@/lib/client/toast";
import { useDialogs } from "@/lib/client/dialogs";
import { useMounted, useNow } from "@/lib/client/clock";
import { PREF, usePref } from "@/lib/client/prefs";
import { minutesOn, playerInfo } from "@/lib/client/progress";
import { fmtDateShort, timeToMinutes } from "@/lib/shared/logic";

function greeting(hour: number) {
  if (hour < 5) return "Burning the midnight oil";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function TodayPage() {
  const { data, today, ui, setUi, updateTask, deleteTask, deleteTasks } = useStore();
  const { confirm } = useDialogs();
  const [showDone, setShowDone] = useState(false);
  const [showOverdue, setShowOverdue] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [planShown, setPlanShown] = usePref<string | null>(PREF.planShown, null);
  const [picks] = usePref<DayPicks | null>(PREF.planPicks, null);
  const mounted = useMounted();
  // Clock-dependent greeting renders after hydration to avoid SSR mismatches.
  const minute = useNow(60_000);
  const first = data.user.name.split(/\s+/)[0];
  const hello = minute === null ? "Hello" : greeting(new Date(minute).getHours());

  const q = ui.searchQuery.trim().toLowerCase();
  const matches = (title: string) => !q || title.toLowerCase().includes(q);
  const tasks = todayTasks(data.tasks, today, null).filter((t) => matches(t.title));
  const pickIds = picks?.date === today ? picks.ids : [];
  const pickRank = (id: string) => {
    const i = pickIds.indexOf(id);
    return i < 0 ? 99 : i;
  };
  // Today's picks first, then the main task, then timed tasks in order, then the rest.
  const openTasks = tasks
    .filter((t) => !t.completed)
    .sort(
      (a, b) =>
        pickRank(a.id) - pickRank(b.id) ||
        Number(b.isPriority) - Number(a.isPriority) ||
        (timeToMinutes(a.startTime) ?? 9999) - (timeToMinutes(b.startTime) ?? 9999),
    );
  const doneTasks = tasks.filter((t) => t.completed);
  // The task to do now gets its own card; searching shows a plain list.
  const nextUp = !q ? openTasks[0] : undefined;
  const rest = nextUp ? openTasks.slice(1) : openTasks;
  const aiEnabled = useAiEnabled();
  const overdue = data.tasks.filter(
    (t): t is typeof t & { dueDate: string } => !t.completed && t.dueDate !== null && t.dueDate < today && matches(t.title),
  );
  const allToday = tasksForDate(data.tasks, today);
  const done = allToday.filter((t) => t.completed).length;
  const total = allToday.length;
  const rate = total ? Math.round((done / total) * 100) : 0;
  const dateLabel = new Date(today + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  // Morning plan: first visit of the day, when there is something to pick from.
  const hasCandidates = planCandidates(data.tasks, today).length > 0;
  const autoPlan = mounted && planShown !== today && hasCandidates;
  const closePlan = () => {
    setPlanShown(today);
    setPlanOpen(false);
  };

  const clearOverdue = async () => {
    const ok = await confirm({
      title: `Delete ${overdue.length} overdue task${overdue.length === 1 ? "" : "s"}?`,
      message: "You can undo this for a few seconds.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (ok) deleteTasks(overdue.map((t) => t.id), `Deleted ${overdue.length} overdue task${overdue.length === 1 ? "" : "s"}`);
  };

  const clearDone = async () => {
    const ok = await confirm({
      title: `Delete ${doneTasks.length} done task${doneTasks.length === 1 ? "" : "s"}?`,
      message: "Your XP, streak and focus history stay.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (ok) deleteTasks(doneTasks.map((t) => t.id), `Cleared ${doneTasks.length} done task${doneTasks.length === 1 ? "" : "s"}`);
  };

  return (
    <div className="page today-page">
      <LegacyImportBanner />

      <section className="hero today-hero" aria-labelledby="today-hello">
        <div className="today-head">
          <p className="hero-eyebrow">{dateLabel}</p>
          <h1 id="today-hello">
            {hello}
            {first ? `, ${first}` : ""}
          </h1>
          <CoachLine period="day" cacheKey={today} />
          <p className="today-sub">
            <span className="today-links">
              {hasCandidates && (
                <button type="button" className="text-link" onClick={() => setPlanOpen(true)}>
                  Plan my day
                </button>
              )}
              <Link href="/calendar" className="text-link" onClick={() => setUi({ selectedDate: null })}>
                <CalendarDays aria-hidden="true" /> Calendar
              </Link>
            </span>
          </p>
        </div>

        <div className="today-progress" aria-label="Today">
          <AtAGlance done={done} total={total} />
          <div className="today-progress-line">
            <span>{total === 0 ? "Nothing planned yet" : done === total ? "All done for today" : `${done} of ${total} done`}</span>
            <span className="muted">{total ? `${rate}%` : ""}</span>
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
        </div>
      </section>

      <section className="today-list" aria-label="Today's tasks">
        {nextUp && (
          <div className="next-up">
            <span className="next-up-label">Next up</span>
            <div className="rows task-list">
              <TaskCard task={nextUp} next />
            </div>
          </div>
        )}
        <div className="rows task-list">
          {rest.map((t) => (
            <TaskCard key={t.id} task={t} />
          ))}
          <QuickAdd />
        </div>
        {openTasks.length === 0 && !q && total === 0 && aiEnabled ? (
          <SpeakDayCard />
        ) : openTasks.length === 0 && (
          <div className="empty-note">
            {q ? (
              <p>No matching tasks.</p>
            ) : total ? (
              <p>Everything is done. Enjoy the rest of your day.</p>
            ) : (
              <>
                <p>Your list is clear.</p>
                <span>Add one clear action above{hasCandidates ? ", or plan your day from what's waiting" : ""}.</span>
              </>
            )}
          </div>
        )}
        <SuggestTasks goalId={null} dueDate={today} />
      </section>

      <TalkToAi />

      {overdue.length > 0 && (
        <section className="block" aria-labelledby="overdue-title">
          <div className="block-head">
            <h2 className="section-title" id="overdue-title">
              <button type="button" className="section-toggle" onClick={() => setShowOverdue((v) => !v)} aria-expanded={showOverdue}>
                <CircleAlert aria-hidden="true" /> Overdue <span className="count">{overdue.length}</span>
                <ChevronDown className={showOverdue ? "flip" : ""} aria-hidden="true" />
              </button>
            </h2>
            <div className="block-actions">
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => overdue.forEach((t) => updateTask(t.id, { dueDate: today }))}
              >
                Move to today
              </button>
              <button className="btn btn-sm btn-ghost danger-text" onClick={clearOverdue}>
                Clear overdue
              </button>
            </div>
          </div>
          {showOverdue && (
            <ul className="rows overdue-rows">
              {overdue.slice(0, 8).map((t) => (
                <li key={t.id}>
                  <span className="row-title">{t.title}</span>
                  <span className="row-end">{fmtDateShort(t.dueDate)}</span>
                  <span className="row-buttons">
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => updateTask(t.id, { dueDate: today })}
                      aria-label={`Move "${t.title}" to today`}
                    >
                      Today
                    </button>
                    <button
                      className="icon-btn icon-btn-sm danger-hover"
                      onClick={() => deleteTask(t.id)}
                      aria-label={`Delete "${t.title}"`}
                      title="Delete"
                    >
                      <Trash2 />
                    </button>
                  </span>
                </li>
              ))}
              {overdue.length > 8 && <li className="muted small">+{overdue.length - 8} more</li>}
            </ul>
          )}
        </section>
      )}

      {doneTasks.length > 0 && (
        <section className="block">
          <div className="block-head">
            <button className="text-btn" onClick={() => setShowDone((s) => !s)} aria-expanded={showDone}>
              {showDone ? "Hide done" : `Show done (${doneTasks.length})`}
              <ChevronDown className={showDone ? "flip" : ""} aria-hidden="true" />
            </button>
            {showDone && (
              <button className="btn btn-sm btn-ghost danger-text" onClick={clearDone}>
                Clear done
              </button>
            )}
          </div>
          {showDone && (
            <div className="rows task-list">
              {doneTasks.map((t) => (
                <TaskCard key={t.id} task={t} />
              ))}
            </div>
          )}
        </section>
      )}

      {(planOpen || autoPlan) && <PlanDay onClose={closePlan} />}
    </div>
  );
}

/** "At a glance": today's focus as the big number, then done, streak and level (they open the Dashboard). */
function AtAGlance({ done, total }: { done: number; total: number }) {
  const { data, today } = useStore();
  const minutes = minutesOn(data, today);
  const streak = useStreak();
  const level = playerInfo(data.user.xp).level;
  const hours = Math.floor(minutes / 60);
  return (
    <nav className="glance" aria-label="At a glance">
      <Link href="/dashboard" className="glance-item glance-hero">
        <span className="glance-label">Focus today</span>
        <strong>
          {hours > 0 ? (
            <>
              {hours}
              <small>h</small> {minutes % 60}
              <small>min</small>
            </>
          ) : (
            <>
              {minutes}
              <small>min</small>
            </>
          )}
        </strong>
      </Link>
      <Link href="/dashboard" className="glance-item">
        <span className="glance-label">Done</span>
        <strong>
          {done}
          <small>/{total}</small>
        </strong>
      </Link>
      <Link href="/dashboard" className="glance-item">
        <span className="glance-label">Streak</span>
        <strong className="glance-streak">
          {streak.count}
          <WeekDots />
        </strong>
      </Link>
      <Link href="/dashboard" className="glance-item">
        <span className="glance-label">Level</span>
        <strong>{level}</strong>
      </Link>
    </nav>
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
  const [focused, setFocused] = useState(false);
  const aiEnabled = useAiEnabled();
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
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && quickAdd()}
        />
        {title.trim() && (
          <button className="btn btn-sm btn-primary" onClick={quickAdd} disabled={adding}>
            Add
          </button>
        )}
        <AiAddButtons text={title} onUsed={() => setTitle("")} />
        <button
          type="button"
          className="btn btn-ghost btn-sm add-more"
          onClick={() => setMore((m) => !m)}
          aria-expanded={more}
          aria-controls="quick-options"
        >
          More <ChevronDown className={more ? "flip" : ""} aria-hidden="true" />
        </button>
      </div>
      {aiEnabled && (focused || title.trim()) && <p className="ai-hint">{AI_ADD_HINT}</p>}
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
            <ListChecks aria-hidden="true" /> All details…
          </button>
        </div>
      )}
    </div>
  );
}
