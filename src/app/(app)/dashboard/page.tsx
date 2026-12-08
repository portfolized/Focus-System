"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CircleCheck,
  Crown,
  Flame,
  ListChecks,
  Lock,
  Share2,
  Smartphone,
  Snowflake,
  Star,
  Target,
  Timer,
  Trophy,
  Wallet,
  Zap,
} from "lucide-react";
import FocusHub from "@/components/FocusHub";
import Rewards from "@/components/Rewards";
import CoachLine from "@/components/CoachLine";
import Insights from "@/components/Insights";
import { DeltaPill, useCountUp } from "@/components/Viz";
import { useStreak, WeekDots } from "@/components/Streak";
import { tasksForDate, useStore, type AnalyticsPeriod } from "@/lib/client/store";
import { useToast } from "@/lib/client/toast";
import { isoWeekKey } from "@/lib/client/prefs";
import { useFinance } from "@/lib/client/finance";
import { formatMoneyCompact, formatPct } from "@/lib/client/money";
import {
  achievements,
  dailyQuests,
  focusMinutes,
  longestStreak,
  minutesOn,
  playerInfo,
  RANKS,
  sessionsOn,
  type Achievement,
} from "@/lib/client/progress";
import { fmtDate, fmtDateShort, shiftDate, toDateStr, XP_REWARDS } from "@/lib/shared/logic";
import type { FinanceSummaryDTO, TaskDTO } from "@/lib/shared/types";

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

const PERIOD_TITLE: Record<AnalyticsPeriod, string> = { day: "Today", week: "Last 7 days", month: "Last 30 days" };

function periodDays(today: string, period: AnalyticsPeriod) {
  const count = period === "day" ? 1 : period === "month" ? 30 : 7;
  return Array.from({ length: count }, (_, i) => shiftDate(today, i - count + 1));
}

function fmtMinutes(m: number) {
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;
}

/** Local day a task was finished (completedAt), falling back to its due day. */
function doneDay(t: TaskDTO) {
  return t.completedAt ? toDateStr(new Date(t.completedAt)) : t.dueDate;
}

/** Dashboard: this week, money this month, focus history, rewards, quests, achievements, phone stats, more stats. */
export default function DashboardPage() {
  const { data, today } = useStore();
  const streak = useStreak();
  const quests = dailyQuests(data, today);
  const questsDone = quests.filter((q) => q.done).length;
  const list = achievements(data);
  const unlocked = list.filter((a) => a.unlocked).length;
  const week = periodDays(today, "week");

  return (
    <div className="page dashboard-page">
      <h1>Dashboard</h1>

      <WeekRecap />

      <MoneyRow />

      <Insights />

      <section className="block" id="history" aria-labelledby="history-title">
        <div className="block-head">
          <h2 className="section-title" id="history-title">
            <Timer aria-hidden="true" /> Focus history
          </h2>
          <span className="legend" aria-hidden="true">
            Less <i className="l0" />
            <i className="l1" />
            <i className="l2" />
            <i className="l3" />
            <i className="l4" /> More
          </span>
        </div>
        <FocusHeatmap frozen={streak.frozen} />
        <StreakLine count={streak.count} frozen={streak.frozen} />
      </section>

      <section className="block" id="rewards" aria-labelledby="rewards-title">
        <h2 className="section-title" id="rewards-title">
          <Star aria-hidden="true" /> Rewards
        </h2>
        <Rewards />
      </section>

      <section className="block" id="quests" aria-labelledby="quests-title">
        <div className="block-head">
          <h2 className="section-title" id="quests-title">
            <ListChecks aria-hidden="true" /> Daily quests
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
            <Trophy aria-hidden="true" /> Achievements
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
                <span className="ach-icon">
                  <Icon aria-hidden="true" />
                </span>
                <div>
                  <strong>{a.title}</strong>
                  <span>{a.unlocked ? a.text : `${a.current}/${a.target} · ${a.text}`}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="block" id="hub" aria-labelledby="hub-title">
        <h2 className="section-title" id="hub-title">
          <Smartphone aria-hidden="true" /> Screen time &amp; reels
        </h2>
        <FocusHub days={week} periodLabel="Last 7 days" />
      </section>

      <details className="disclosure" id="stats">
        <summary>More stats</summary>
        <MoreStats />
      </details>
    </div>
  );
}

/** "This week": the last 7 days at a glance (today's numbers underneath), an AI line, and Share. */
function WeekRecap() {
  const { data, today } = useStore();
  const toast = useToast();
  const streak = useStreak();
  const player = playerInfo(data.user.xp);
  const days = periodDays(today, "week");
  const daySet = new Set(days);
  const minutes = focusMinutes(data, daySet);
  const tasksDone = data.tasks.filter((t) => t.completed && daySet.has(doneDay(t) ?? "")).length;
  const todays = tasksForDate(data.tasks, today);
  const doneToday = todays.filter((t) => t.completed).length;
  const minutesToday = minutesOn(data, today);
  const sessionsToday = sessionsOn(data, today);
  const best = days
    .map((d) => ({ d, m: minutesOn(data, d) }))
    .filter((x) => x.m > 0)
    .sort((a, b) => b.m - a.m)[0];
  const bestLabel = best ? new Date(best.d + "T00:00:00").toLocaleDateString("en-US", { weekday: "long" }) : null;
  const hours = Math.round((minutes / 60) * 10) / 10;

  const share = async () => {
    const text =
      `My week on Focus System: ${hours} h of focus, ${tasksDone} task${tasksDone === 1 ? "" : "s"} done, ` +
      `${streak.count}-day streak.` +
      (bestLabel ? ` Best day: ${bestLabel}.` : "");
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied", "success");
    } catch {
      toast("Could not copy", "error");
    }
  };

  return (
    <section className="hero recap" aria-labelledby="recap-title">
      <div className="recap-head">
        <div>
          <h2 id="recap-title">This week</h2>
          <span className="muted small">
            {fmtDateShort(days[0])} – {fmtDateShort(today)}
            {best ? ` · best day ${bestLabel?.slice(0, 3)}, ${fmtMinutes(best.m)}` : ""}
          </span>
        </div>
        <button type="button" className="btn btn-sm btn-secondary" onClick={share}>
          <Share2 aria-hidden="true" /> Share
        </button>
      </div>
      <dl className="recap-stats">
        <div>
          <dt>Focus</dt>
          <dd>
            {hours}
            <small> h</small>
          </dd>
          <dd className="recap-sub">
            {minutesToday} min today · {sessionsToday} session{sessionsToday === 1 ? "" : "s"}
          </dd>
        </div>
        <div>
          <dt>Tasks done</dt>
          <dd>{tasksDone}</dd>
          <dd className="recap-sub">{todays.length ? `${doneToday} of ${todays.length} today` : "nothing planned today"}</dd>
        </div>
        <div>
          <dt>Streak</dt>
          <dd>
            {streak.count}
            <small> {streak.count === 1 ? "day" : "days"}</small>
          </dd>
          <dd className="recap-sub">
            <WeekDots />
          </dd>
        </div>
        <div>
          <dt>Level</dt>
          <dd>{player.level}</dd>
          <dd className="recap-sub recap-level">
            <span>{player.rank.title}</span>
            <span className="bar bar-xs" role="progressbar" aria-label={`${player.pct}% to level ${player.level + 1}`} aria-valuenow={player.pct} aria-valuemin={0} aria-valuemax={100}>
              <i style={{ width: `${player.pct}%` }} />
            </span>
          </dd>
        </div>
      </dl>
      <CoachLine period="week" cacheKey={isoWeekKey(today)} className="recap-line" />
    </section>
  );
}

/** "Money this month": four numbers from Finance, or one quiet line before anything is tracked. */
function MoneyRow() {
  const { data, today } = useStore();
  const { data: s } = useFinance(today.slice(0, 7));
  if (!s) return null;
  const currency = s.currency || data.user.settings.currency || "USD";
  const money = (c: number) => formatMoneyCompact(c, currency);
  const tracked = s.accounts.length > 0 || s.totals.txCount > 0 || s.trend.some((t) => t.income || t.expense);
  if (!tracked) {
    return (
      <p className="money-quiet">
        <Link href="/finance" className="text-link">
          Track your money in Finance <ArrowRight aria-hidden="true" />
        </Link>
      </p>
    );
  }
  const t = s.totals;
  return <MoneyTiles t={t} money={money} />;
}

function MoneyTiles({ t, money }: { t: FinanceSummaryDTO["totals"]; money: (c: number) => string }) {
  const spent = useCountUp(t.expense);
  const saved = useCountUp(t.net);
  const netWorth = useCountUp(t.netWorth);
  return (
    <section className="block money-row" aria-labelledby="money-title">
      <div className="block-head">
        <h2 className="section-title" id="money-title">
          <Wallet aria-hidden="true" /> Money this month
        </h2>
        <Link href="/finance" className="text-link small-link">
          Open Finance <ArrowRight aria-hidden="true" />
        </Link>
      </div>
      <div className="tiles">
        <div className="tile">
          <span className="tile-label">
            Spent <DeltaPill current={t.expense} prev={t.prevExpense} upIsGood={false} title="vs last month" />
          </span>
          <strong>{money(spent)}</strong>
          <span className="tile-sub">last month {money(t.prevExpense)}</span>
        </div>
        <div className="tile">
          <span className="tile-label">Saved</span>
          <strong>{money(saved)}</strong>
          <span className="tile-sub">of {money(t.income)} in</span>
        </div>
        <div className="tile">
          <span className="tile-label">Savings rate</span>
          <strong>{t.savingsRate == null ? "—" : formatPct(t.savingsRate)}</strong>
          <span className="tile-sub">{t.savingsRate == null ? "no income yet" : "of income kept"}</span>
        </div>
        <div className="tile">
          <span className="tile-label">Net worth</span>
          <strong>{money(netWorth)}</strong>
          <span className="tile-sub">owed {money(t.liabilities)}</span>
        </div>
      </div>
    </section>
  );
}

function StreakLine({ count, frozen }: { count: number; frozen: string[] }) {
  const { data } = useStore();
  const best = Math.max(count, longestStreak(data.streakDays));
  return (
    <div className="streak-line">
      <span className="streak-count">
        <Flame aria-hidden="true" /> {count}-day streak
      </span>
      <span className="muted">· best {best}</span>
      {frozen.length > 0 && (
        <span className="freeze-chip" title={`Streak freeze used: ${frozen.map(fmtDate).join(", ")}`}>
          <Snowflake aria-hidden="true" /> {frozen.length} freeze{frozen.length === 1 ? "" : "s"} used
        </span>
      )}
      <span className="streak-hint">1 freeze per week keeps your streak alive</span>
    </div>
  );
}

const WEEKS = 20;

/** Focus minutes per day for the last 20 weeks, in five emerald steps. */
function FocusHeatmap({ frozen }: { frozen: string[] }) {
  const { data, today } = useStore();
  const [hover, setHover] = useState<string | null>(null);
  const end = new Date(today + "T00:00:00");
  // Columns are whole weeks (Monday first), ending with this week.
  const lastDay = shiftDate(today, 6 - ((end.getDay() + 6) % 7));
  const total = WEEKS * 7;
  const cells = Array.from({ length: total }, (_, i) => shiftDate(lastDay, i - total + 1));
  const byDay = new Map<string, number>();
  for (const l of data.pomoLogs) {
    byDay.set(l.date, (byDay.get(l.date) ?? 0) + (l.minutes || (l.sessions || 1) * data.user.settings.pomoWork));
  }
  const frozenSet = new Set(frozen);
  const level = (m: number) => (m === 0 ? 0 : m < 25 ? 1 : m < 60 ? 2 : m < 120 ? 3 : 4);
  const months = Array.from({ length: WEEKS }, (_, w) => {
    const first = cells[w * 7];
    const prev = w > 0 ? cells[(w - 1) * 7] : null;
    const label = new Date(first + "T00:00:00").toLocaleDateString("en-US", { month: "short" });
    return !prev || first.slice(5, 7) !== prev.slice(5, 7) ? label : "";
  });
  const caption = (ds: string) => {
    const m = byDay.get(ds) ?? 0;
    return `${fmtDate(ds)} · ${m ? `${m} min focus` : "no focus"}${frozenSet.has(ds) ? " · streak freeze" : ""}`;
  };
  const totalMin = cells.reduce((s, d) => s + (byDay.get(d) ?? 0), 0);

  return (
    <div className="fheat">
      <div className="fheat-scroll">
        <div className="fheat-grid" style={{ "--weeks": WEEKS } as React.CSSProperties}>
          <div className="fheat-months" aria-hidden="true">
            {months.map((m, i) => (
              <span key={i}>{m}</span>
            ))}
          </div>
          <div className="fheat-days" aria-hidden="true">
            <span>Mon</span>
            <span />
            <span>Wed</span>
            <span />
            <span>Fri</span>
            <span />
            <span />
          </div>
          <div className="fheat-cells" onMouseLeave={() => setHover(null)}>
            {cells.map((ds) => {
              const future = ds > today;
              const m = byDay.get(ds) ?? 0;
              return (
                <i
                  key={ds}
                  className={`${future ? "future" : `l${level(m)}`} ${frozenSet.has(ds) ? "frozen" : ""} ${ds === today ? "today" : ""}`}
                  title={future ? undefined : caption(ds)}
                  onMouseEnter={() => !future && setHover(ds)}
                >
                  {frozenSet.has(ds) && <Snowflake aria-hidden="true" />}
                </i>
              );
            })}
          </div>
        </div>
      </div>
      <p className="fheat-caption muted small" aria-live="polite">
        {hover ? caption(hover) : `${fmtMinutes(totalMin)} of focus in the last ${WEEKS} weeks`}
      </p>
    </div>
  );
}

/** Period stats, charts, goals, priorities and how levels work (folded away by default). */
function MoreStats() {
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
  const minutesByDay = days.map((ds) => minutesOn(data, ds));
  const maxMinutes = Math.max(30, ...minutesByDay);
  const dense = days.length > 10;
  const dayLabel = (ds: string) =>
    dense ? new Date(ds + "T00:00:00").getDate() : new Date(ds + "T00:00:00").toLocaleDateString("en-US", { weekday: "short" });
  const player = playerInfo(data.user.xp);

  return (
    <div className="more-stats">
      <div className="sub-block">
        <div className="block-head">
          <h3 className="sub-title">{PERIOD_TITLE[period]}</h3>
          <div className="segmented segmented-sm" role="group" aria-label="Period">
            {(["day", "week", "month"] as const).map((p) => (
              <button key={p} className={period === p ? "active" : ""} aria-pressed={period === p} onClick={() => setUi({ analyticsPeriod: p })}>
                {p === "day" ? "Today" : p === "week" ? "Week" : "Month"}
              </button>
            ))}
          </div>
        </div>
        <div className="numbers">
          <Num label="Done" value={String(done.length)} sub={`of ${tasks.length} tasks`} />
          <Num label="Focus time" value={fmtMinutes(minutes)} sub={`${sessions} session${sessions === 1 ? "" : "s"}`} />
          <Num label="Daily average" value={String(avg)} sub="tasks a day" />
          <Num label="Best day" value={bestDay ? String(bestDay.done) : "—"} sub={bestDay ? fmtDateShort(bestDay.date) : "nothing done yet"} />
        </div>
      </div>

      {days.length > 1 && (
        <>
          <div className="sub-block">
            <h3 className="sub-title">Tasks completed</h3>
            <div className={`bars ${dense ? "dense" : ""}`}>
              {days.map((ds) => {
                const l = tasksForDate(data.tasks, ds);
                const d = l.filter((t) => t.completed).length;
                const r = l.length ? Math.round((d / l.length) * 100) : 0;
                return (
                  <div className="bar-col" key={ds} title={`${fmtDateShort(ds)}: ${d}/${l.length} (${r}%)`}>
                    <div className="bar-v">
                      <i className={r >= 80 ? "good" : r >= 40 ? "" : "low"} style={{ height: `${l.length ? Math.max(4, r) : 0}%` }} />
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
        <h3 className="sub-title">How levels work</h3>
        <p className="muted small">
          {player.rank.title} · Level {player.level} · {100 - player.xpInLevel} XP to level {player.level + 1} ·{" "}
          {data.user.xp.toLocaleString("en-US")} XP total
        </p>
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
        <div className="ranks">
          {RANKS.map((r) => {
            const reached = player.level >= r.level;
            const current = player.rank.title === r.title;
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

function Num({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="num">
      <strong>{value}</strong>
      <span>{label}</span>
      <em>{sub}</em>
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
    rows.push({ key: "none", title: "No goal", color: "var(--text-3)", total: none.length, done: none.filter((t) => t.completed).length });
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
