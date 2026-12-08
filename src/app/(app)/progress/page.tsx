"use client";

import {
  Check,
  CircleCheck,
  Crown,
  Flame,
  ListChecks,
  Lock,
  Star,
  Target,
  Timer,
  Trophy,
  Zap,
} from "lucide-react";
import FocusHub from "@/components/FocusHub";
import { tasksForDate, useStore, type AnalyticsPeriod } from "@/lib/client/store";
import {
  achievements,
  currentStreak,
  dailyQuests,
  focusMinutes,
  longestStreak,
  playerInfo,
  RANKS,
  sessionsOn,
  type Achievement,
} from "@/lib/client/progress";
import { fmtDateShort, shiftDate, XP_REWARDS } from "@/lib/shared/logic";
import type { TaskDTO } from "@/lib/shared/types";

const ICONS: Record<Achievement["icon"], typeof Check> = {
  check: CircleCheck,
  flame: Flame,
  timer: Timer,
  star: Star,
  target: Target,
  crown: Crown,
  trophy: Trophy,
  zap: Zap,
};

const EARN = [
  { icon: CircleCheck, label: "Complete a task", xp: XP_REWARDS.task },
  { icon: Zap, label: "Complete your main task", xp: XP_REWARDS.priorityTask },
  { icon: Timer, label: "Finish a focus session", xp: XP_REWARDS.focusSession },
  { icon: ListChecks, label: "Complete a subtask", xp: XP_REWARDS.subtask },
];

const PERIOD_TITLE: Record<AnalyticsPeriod, string> = { day: "Today", week: "This week", month: "This month" };

function periodDays(today: string, period: AnalyticsPeriod) {
  const count = period === "day" ? 1 : period === "month" ? 30 : 7;
  return Array.from({ length: count }, (_, i) => shiftDate(today, i - count + 1));
}

/** Progress: stats, level & rewards, and the Focus hub in one place (same order as the app). */
export default function ProgressPage() {
  const { data, today, ui, setUi } = useStore();
  const period = ui.analyticsPeriod;
  const days = periodDays(today, period);
  const daySet = new Set(days);
  const tasks = data.tasks.filter((t) => t.dueDate !== null && daySet.has(t.dueDate));
  const done = tasks.filter((t) => t.completed);
  const sessions = days.reduce((s, d) => s + sessionsOn(data, d), 0);
  const minutes = focusMinutes(data, daySet);
  const bestDay = days
    .map((ds) => ({ date: ds, done: tasksForDate(data.tasks, ds).filter((x) => x.completed).length }))
    .filter((d) => d.done > 0)
    .sort((a, b) => b.done - a.done)[0];
  const avg = days.length ? Math.round((done.length / days.length) * 10) / 10 : 0;
  const periodLabel = period === "day" ? "Today" : period === "week" ? "Last 7 days" : "Last 30 days";

  const player = playerInfo(data.user.xp);
  const streak = currentStreak(data, today);
  const best = longestStreak(data.streakDays);
  const quests = dailyQuests(data, today);
  const questsDone = quests.filter((q) => q.done).length;
  const list = achievements(data);
  const unlocked = list.filter((a) => a.unlocked).length;

  return (
    <div className="page progress-page">
      <h1>Progress</h1>

      <section className="block" id="stats" aria-labelledby="stats-title">
        <div className="block-head">
          <h2 className="section-title" id="stats-title">
            {PERIOD_TITLE[period]}
          </h2>
          <div className="segmented segmented-sm" role="group" aria-label="Period">
            {(["day", "week", "month"] as const).map((p) => (
              <button
                key={p}
                className={period === p ? "active" : ""}
                aria-pressed={period === p}
                onClick={() => setUi({ analyticsPeriod: p })}
              >
                {p === "day" ? "Today" : p === "week" ? "Week" : "Month"}
              </button>
            ))}
          </div>
        </div>
        <div className="numbers">
          <Num label="Done" value={String(done.length)} sub={`of ${tasks.length} tasks`} />
          <Num label="Focus time" value={fmtMinutes(minutes)} sub={`${sessions} session${sessions === 1 ? "" : "s"}`} />
          <Num label="Daily average" value={String(avg)} sub="tasks a day" />
          <Num
            label="Best day"
            value={bestDay ? String(bestDay.done) : "—"}
            sub={bestDay ? fmtDateShort(bestDay.date) : "nothing done yet"}
          />
        </div>
        <details className="disclosure">
          <summary>More stats</summary>
          <MoreStats days={days} tasks={tasks} />
        </details>
      </section>

      <section className="block" id="rewards" aria-labelledby="level-title">
        <h2 className="section-title" id="level-title">
          Level
        </h2>
        <div className="level">
          <div className="level-line">
            <strong>
              {player.rank.title} · Level {player.level}
            </strong>
            <span className="muted">
              {100 - player.xpInLevel} XP to level {player.level + 1}
            </span>
          </div>
          <div
            className="bar bar-xs"
            role="progressbar"
            aria-label="XP to next level"
            aria-valuenow={player.pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <i style={{ width: `${player.pct}%` }} />
          </div>
          <p className="muted small">
            <Flame className="inline-icon" aria-hidden="true" /> {streak} day streak · best {best} · {data.user.xp.toLocaleString("en-US")}{" "}
            XP total
            {player.rank.next && ` · ${player.rank.next.title} at level ${player.rank.next.level}`}
          </p>
        </div>
        <details className="disclosure">
          <summary>How levels work</summary>
          <LevelDetails level={player.level} rankTitle={player.rank.title} />
        </details>
      </section>

      <section className="block" id="quests" aria-labelledby="quests-title">
        <div className="block-head">
          <h2 className="section-title" id="quests-title">
            Daily quests
          </h2>
          <span className="muted small">
            {questsDone} of {quests.length}
          </span>
        </div>
        <ul className="rows quest-rows">
          {quests.map((q) => (
            <li key={q.id} className={q.done ? "done" : ""}>
              <span className={`check ${q.done ? "on" : ""}`} aria-hidden="true">
                <Check />
              </span>
              <span className="row-title">{q.title}</span>
              <span className="row-end">
                {Math.min(q.current, q.target)}/{q.target}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="block" id="achievements" aria-labelledby="ach-title">
        <div className="block-head">
          <h2 className="section-title" id="ach-title">
            Achievements
          </h2>
          <span className="muted small">
            {unlocked} of {list.length}
          </span>
        </div>
        <ul className="ach-grid">
          {list.map((a) => {
            const Icon = a.unlocked ? ICONS[a.icon] : Lock;
            return (
              <li key={a.id} className={a.unlocked ? "unlocked" : ""} title={a.text}>
                <Icon aria-hidden="true" />
                <div>
                  <strong>{a.title}</strong>
                  <span>{a.unlocked ? a.text : `${a.current}/${a.target}`}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="block" id="hub" aria-labelledby="hub-title">
        <h2 className="section-title" id="hub-title">
          Screen time &amp; reels
        </h2>
        <FocusHub days={days} periodLabel={periodLabel} />
      </section>
    </div>
  );
}

function fmtDay(ds: string) {
  return new Date(ds + "T00:00:00").toLocaleDateString("en-US", { weekday: "short" });
}

function fmtMinutes(m: number) {
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function Num({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="num">
      <strong>{value}</strong>
      <span>{label}</span>
      <em>{sub}</em>
    </div>
  );
}

/** Charts, goals, priorities and the 12-week activity grid (folded away by default). */
function MoreStats({ days, tasks }: { days: string[]; tasks: TaskDTO[] }) {
  const { data } = useStore();
  const minutesByDay = days.map((ds) => focusMinutes(data, new Set([ds])));
  const maxMinutes = Math.max(30, ...minutesByDay);
  const dense = days.length > 10;
  const dayLabel = (ds: string) => (dense ? new Date(ds + "T00:00:00").getDate() : fmtDay(ds));

  return (
    <div className="more-stats">
      {days.length > 1 && (
        <>
          <div className="sub-block">
            <h3 className="sub-title">Tasks completed</h3>
            <div className={`bars ${dense ? "dense" : ""}`}>
              {days.map((ds) => {
                const list = tasksForDate(data.tasks, ds);
                const d = list.filter((t) => t.completed).length;
                const r = list.length ? Math.round((d / list.length) * 100) : 0;
                return (
                  <div className="bar-col" key={ds} title={`${fmtDateShort(ds)}: ${d}/${list.length} (${r}%)`}>
                    <div className="bar-v">
                      <i className={r >= 80 ? "good" : r >= 40 ? "" : "low"} style={{ height: `${list.length ? Math.max(4, r) : 0}%` }} />
                    </div>
                    <span>{dayLabel(ds)}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="sub-block">
            <h3 className="sub-title">Focus minutes</h3>
            <div className={`bars ${dense ? "dense" : ""}`}>
              {days.map((ds, i) => (
                <div className="bar-col" key={ds} title={`${fmtDateShort(ds)}: ${minutesByDay[i]} min`}>
                  <div className="bar-v">
                    <i className="focus" style={{ height: `${(minutesByDay[i] / maxMinutes) * 100}%` }} />
                  </div>
                  <span>{dayLabel(ds)}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="sub-block">
        <h3 className="sub-title">By goal</h3>
        <GoalBreakdown tasks={tasks} />
      </div>

      <div className="sub-block">
        <h3 className="sub-title">Open tasks by priority</h3>
        <Matrix tasks={tasks} />
      </div>

      <div className="sub-block">
        <div className="block-head">
          <h3 className="sub-title">Activity · last 12 weeks</h3>
          <span className="legend" aria-hidden="true">
            Less <i className="l0" />
            <i className="l1" />
            <i className="l2" />
            <i className="l3" />
            <i className="l4" /> More
          </span>
        </div>
        <Heatmap />
      </div>
    </div>
  );
}

/** How to earn XP, the streak calendar and the rank ladder. */
function LevelDetails({ level, rankTitle }: { level: number; rankTitle: string }) {
  const { data, today } = useStore();
  const active = new Set(data.streakDays);
  const days = Array.from({ length: 35 }, (_, i) => shiftDate(today, i - 34));
  return (
    <div className="more-stats">
      <div className="sub-block">
        <h3 className="sub-title">How to earn XP</h3>
        <ul className="rows">
          {EARN.map(({ icon: Icon, label, xp }) => (
            <li key={label}>
              <Icon className="row-icon" aria-hidden="true" />
              <span className="row-title">{label}</span>
              <span className="row-end">+{xp} XP</span>
            </li>
          ))}
        </ul>
        <p className="muted small">Every 100 XP is a new level.</p>
      </div>

      <div className="sub-block">
        <h3 className="sub-title">Streak · last 5 weeks</h3>
        <div className="streak-grid">
          {days.map((ds) => (
            <i
              key={ds}
              title={`${fmtDateShort(ds)}${active.has(ds) ? " · active" : ""}`}
              className={`${active.has(ds) ? "on" : ""} ${ds === today ? "today" : ""}`}
            />
          ))}
        </div>
        <p className="muted small">A day counts when you add or complete a task, or finish a session.</p>
      </div>

      <div className="sub-block">
        <h3 className="sub-title">Ranks</h3>
        <div className="ranks">
          {RANKS.map((r) => {
            const reached = level >= r.level;
            const current = rankTitle === r.title;
            return (
              <div key={r.title} className={`rank ${reached ? "reached" : ""} ${current ? "current" : ""}`}>
                <Crown aria-hidden="true" />
                <strong>{r.title}</strong>
                <span>Level {r.level}+</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** One cell per day for 12 weeks, shaded by tasks completed + focus sessions. */
function Heatmap() {
  const { data, today } = useStore();
  const end = new Date(today + "T00:00:00");
  // Finish the grid on Saturday of this week so columns are whole weeks.
  const lastDay = shiftDate(today, 6 - end.getDay());
  const cells = Array.from({ length: 84 }, (_, i) => shiftDate(lastDay, i - 83));
  const doneByDay = new Map<string, number>();
  for (const t of data.tasks) if (t.completed && t.dueDate) doneByDay.set(t.dueDate, (doneByDay.get(t.dueDate) ?? 0) + 1);
  return (
    <div className="heatmap">
      {cells.map((ds) => {
        const score = (doneByDay.get(ds) ?? 0) + sessionsOn(data, ds);
        const level = ds > today ? -1 : score === 0 ? 0 : score <= 2 ? 1 : score <= 4 ? 2 : score <= 7 ? 3 : 4;
        return (
          <i
            key={ds}
            className={level < 0 ? "future" : `l${level}`}
            title={ds > today ? "" : `${fmtDateShort(ds)}: ${doneByDay.get(ds) ?? 0} tasks, ${sessionsOn(data, ds)} sessions`}
          />
        );
      })}
    </div>
  );
}

function GoalBreakdown({ tasks }: { tasks: TaskDTO[] }) {
  const { data } = useStore();
  const rows = data.goals
    .map((g) => {
      const gt = tasks.filter((t) => t.goalId === g.id);
      return { key: g.id, title: g.title, color: g.color, total: gt.length, done: gt.filter((t) => t.completed).length };
    })
    .filter((r) => r.total > 0);
  const none = tasks.filter((t) => !t.goalId);
  if (none.length) {
    rows.push({
      key: "none",
      title: "No goal",
      color: "var(--text-3)",
      total: none.length,
      done: none.filter((t) => t.completed).length,
    });
  }
  if (!rows.length) return <p className="muted small">No tasks in this period yet.</p>;
  return (
    <div className="breakdown">
      {rows.map((r) => {
        const pct = r.total ? Math.round((r.done / r.total) * 100) : 0;
        return (
          <div className="breakdown-row" key={r.key}>
            <span className="dot" style={{ background: r.color }} />
            <div>
              <strong>{r.title}</strong>
              <div className="bar bar-xs">
                <i style={{ width: `${pct}%`, background: r.color }} />
              </div>
            </div>
            <em>
              {r.done}/{r.total}
            </em>
          </div>
        );
      })}
    </div>
  );
}

function Matrix({ tasks }: { tasks: TaskDTO[] }) {
  const open = tasks.filter((t) => !t.completed);
  const keys = [
    ["do-first", "Do first", "Urgent · important"],
    ["schedule", "Schedule", "Important"],
    ["delegate", "Delegate", "Urgent"],
    ["eliminate", "Eliminate", "Neither"],
  ] as const;
  const unset = open.filter((t) => !t.eisenhower).length;
  return (
    <>
      <div className="matrix">
        {keys.map(([k, label, hint]) => (
          <div className={`matrix-cell m-${k}`} key={k}>
            <strong>{open.filter((t) => t.eisenhower === k).length}</strong>
            <span>{label}</span>
            <em>{hint}</em>
          </div>
        ))}
      </div>
      {unset > 0 && <p className="muted small">{unset} open task(s) have no priority set. Set it in the task editor.</p>}
    </>
  );
}
