"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, ListChecks, PiggyBank, Plus, Split, Target, Wallet, X } from "lucide-react";
import { EmptyLine } from "@/components/Viz";
import GoalSheet from "@/components/finance/GoalSheet";
import MoveSheet from "@/components/finance/MoveSheet";
import DistributeSheet from "@/components/finance/DistributeSheet";
import { GoalCard, type SavingsSheet } from "@/components/finance/SavingsTab";
import { useEscape } from "@/lib/client/escape";
import { useFinance } from "@/lib/client/finance";
import { goalTasks, type GoalTasks } from "@/lib/client/goals";
import { formatMoney, formatPct } from "@/lib/client/money";
import { useStore } from "@/lib/client/store";
import type { GoalDTO } from "@/lib/shared/types";

type Show = "all" | "do" | "save";
const SHOWS: { id: Show; label: string; icon: typeof Target }[] = [
  { id: "all", label: "All", icon: Target },
  { id: "do", label: "To do", icon: ListChecks },
  { id: "save", label: "To save", icon: PiggyBank },
];

/**
 * Goals: everything you are working towards in one place. "To do" goals are made of tasks,
 * "To save" goals are made of money set aside (the same ones as Finance → Savings).
 */
export default function GoalsPage() {
  const { data, today, createGoal } = useStore();
  const fin = useFinance(today.slice(0, 7));
  const plan = fin.data?.plan ?? null;
  const currency = fin.data?.currency || data.user.settings.currency || "USD";
  const money = (c: number) => formatMoney(c, currency);
  const [show, setShow] = useState<Show>("all");
  const [sheet, setSheet] = useState<SavingsSheet | null>(null);
  const [choosing, setChoosing] = useState(false);
  const close = () => setSheet(null);

  const standalone = goalTasks(data.tasks, null);
  const perGoal = data.goals.map((g) => ({ goal: g, tasks: goalTasks(data.tasks, g.id) }));
  const inGoals = perGoal.reduce((n, g) => n + g.tasks.total, 0);
  const doneInGoals = perGoal.reduce((n, g) => n + g.tasks.done.length, 0);
  const taskRatio = inGoals ? doneInGoals / inGoals : 0;

  const saving = plan?.goals.filter((g) => !g.archived) ?? [];
  const withTarget = saving.filter((g) => g.target != null);
  const targetTotal = withTarget.reduce((n, g) => n + (g.target ?? 0), 0);
  const savedToTarget = withTarget.reduce((n, g) => n + Math.min(g.saved, g.target ?? 0), 0);
  const saveRatio = targetTotal ? savedToTarget / targetTotal : 0;

  const hasDo = data.goals.length > 0 || standalone.total > 0;
  const newGoal = (kind: "do" | "save") => {
    setChoosing(false);
    if (kind === "do") void createGoal();
    else setSheet({ kind: "goal", goal: null });
  };

  return (
    <div className="page goals-page">
      <div className="page-head">
        <h1>Goals</h1>
        <button className="btn btn-primary" onClick={() => (show === "do" ? newGoal("do") : show === "save" ? newGoal("save") : setChoosing(true))}>
          <Plus aria-hidden="true" /> New goal
        </button>
      </div>

      <section className="goals-summary" aria-label="Where your goals stand">
        <button type="button" className={`goals-stat do ${show === "do" ? "on" : ""}`} onClick={() => setShow(show === "do" ? "all" : "do")} aria-pressed={show === "do"}>
          <span className="goals-stat-label">
            <ListChecks aria-hidden="true" /> To do
          </span>
          <strong>
            {doneInGoals}
            <small> of {inGoals} tasks done</small>
          </strong>
          <span className="bar bar-xs" aria-hidden="true">
            <i style={{ width: `${taskRatio * 100}%` }} />
          </span>
          <span className="goals-stat-sub">
            {data.goals.length} {data.goals.length === 1 ? "goal" : "goals"}
            {inGoals > 0 && ` · ${formatPct(taskRatio)}`}
          </span>
        </button>
        <button type="button" className={`goals-stat save ${show === "save" ? "on" : ""}`} onClick={() => setShow(show === "save" ? "all" : "save")} aria-pressed={show === "save"}>
          <span className="goals-stat-label">
            <PiggyBank aria-hidden="true" /> To save
          </span>
          <strong>
            {plan ? money(targetTotal > 0 ? savedToTarget : plan.setAside) : "—"}
            <small> {targetTotal > 0 ? `of ${money(targetTotal)}` : "set aside"}</small>
          </strong>
          <span className="bar bar-xs" aria-hidden="true">
            <i style={{ width: `${saveRatio * 100}%` }} />
          </span>
          <span className="goals-stat-sub">
            {saving.length} {saving.length === 1 ? "goal" : "goals"}
            {plan?.hasMoneyAccounts ? ` · ${money(plan.spendable)} free to spend` : ""}
          </span>
        </button>
      </section>

      <div className="segmented goals-tabs" role="tablist" aria-label="Kind of goal">
        {SHOWS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={show === t.id} className={show === t.id ? "active" : ""} onClick={() => setShow(t.id)}>
            <t.icon aria-hidden="true" /> {t.label}
          </button>
        ))}
      </div>

      {show !== "save" && (
        <section className="block" aria-labelledby="do-title">
          <div className="block-head">
            <h2 className="section-title" id="do-title">
              <ListChecks aria-hidden="true" /> To do {data.goals.length > 0 && <span className="count">{data.goals.length}</span>}
            </h2>
            {hasDo && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => newGoal("do")}>
                <Plus aria-hidden="true" /> New goal
              </button>
            )}
          </div>
          {!hasDo ? (
            <EmptyLine
              icon={<Target />}
              action={
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => newGoal("do")}>
                  <Plus aria-hidden="true" /> New goal
                </button>
              }
            >
              Make a goal for each thing you&apos;re working towards, then add the tasks that move it forward.
            </EmptyLine>
          ) : (
            <ul className="rows goal-rows">
              {perGoal.map(({ goal, tasks }) => (
                <GoalRow key={goal.id} goal={goal} tasks={tasks} />
              ))}
              {standalone.total > 0 && <GoalRow goal={null} tasks={standalone} />}
            </ul>
          )}
        </section>
      )}

      {show !== "do" && (
        <section className="block" aria-labelledby="save-title">
          <div className="block-head">
            <h2 className="section-title" id="save-title">
              <PiggyBank aria-hidden="true" /> To save {saving.length > 0 && <span className="count">{saving.length}</span>}
            </h2>
            {saving.length > 0 && (
              <div className="btn-row">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSheet({ kind: "distribute" })}>
                  <Split aria-hidden="true" /> Divide my money
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => newGoal("save")}>
                  <Plus aria-hidden="true" /> New goal
                </button>
              </div>
            )}
          </div>
          {!plan ? (
            fin.error ? (
              <p className="form-error" role="alert">
                {fin.error}
              </p>
            ) : (
              <span className="sk sk-block" aria-busy="true" aria-label="Loading" />
            )
          ) : saving.length === 0 ? (
            <EmptyLine
              icon={<PiggyBank />}
              action={
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => newGoal("save")}>
                  <Plus aria-hidden="true" /> New goal
                </button>
              }
            >
              Make a goal for each thing you&apos;re saving for: an emergency fund, a trip, a new laptop.
            </EmptyLine>
          ) : (
            <>
              <ul className="goal-grid">
                {saving.map((g) => (
                  <GoalCard key={g.id} g={g} money={money} onSheet={setSheet} />
                ))}
              </ul>
              <Link href="/finance" className="text-link goals-more">
                <Wallet aria-hidden="true" /> Accounts, budgets and spending are in Finance
              </Link>
            </>
          )}
        </section>
      )}

      {choosing && <NewGoalChoice onPick={newGoal} onClose={() => setChoosing(false)} />}
      {sheet?.kind === "goal" && <GoalSheet goal={sheet.goal} currency={currency} today={today} onClose={close} />}
      {sheet?.kind === "move" && plan && <MoveSheet goal={sheet.goal} out={sheet.out} spendable={plan.spendable} currency={currency} onClose={close} />}
      {sheet?.kind === "distribute" && plan && <DistributeSheet plan={plan} currency={currency} onClose={close} />}
    </div>
  );
}

/** "New goal" from the All view: is it something to do or something to save for? */
function NewGoalChoice({ onPick, onClose }: { onPick: (kind: "do" | "save") => void; onClose: () => void }) {
  useEscape(onClose);
  return (
    <div className="modal-overlay fin-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal fin-sheet" role="dialog" aria-modal="true" aria-labelledby="new-goal-title">
        <div className="modal-head">
          <h3 id="new-goal-title">New goal</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        <div className="goal-kinds">
          <button type="button" className="goal-kind do" onClick={() => onPick("do")} autoFocus>
            <span className="goal-kind-icon" aria-hidden="true">
              <ListChecks />
            </span>
            <span>
              <strong>Something to do</strong>
              <small>A project or habit you move forward with tasks and focus sessions.</small>
            </span>
            <ChevronRight aria-hidden="true" />
          </button>
          <button type="button" className="goal-kind save" onClick={() => onPick("save")}>
            <span className="goal-kind-icon" aria-hidden="true">
              <PiggyBank />
            </span>
            <span>
              <strong>Something to save for</strong>
              <small>Money you set aside bit by bit, with a target and a date if you like.</small>
            </span>
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

function GoalRow({ goal, tasks }: { goal: GoalDTO | null; tasks: GoalTasks }) {
  const color = goal?.color ?? "var(--text-3)";
  const pct = tasks.total ? Math.round((tasks.done.length / tasks.total) * 100) : 0;
  const open = tasks.total - tasks.done.length;
  return (
    <li>
      <Link href={`/goals/${goal?.id ?? "none"}`} className="goal-row" style={{ "--goal": color } as React.CSSProperties}>
        <span className="goal-dot" style={{ background: color }} aria-hidden="true" />
        <span className="goal-row-body">
          <span className="goal-row-line">
            <strong>{goal?.title ?? "No goal"}</strong>
            <span className="muted small">
              {tasks.total === 0 ? "No tasks yet" : open === 0 ? "All done" : `${tasks.done.length} of ${tasks.total} done`}
            </span>
          </span>
          <span className="bar bar-xs goal-bar-progress" aria-hidden="true">
            <i style={{ width: `${pct}%` }} />
          </span>
        </span>
        <ChevronRight className="goal-chevron" aria-hidden="true" />
      </Link>
    </li>
  );
}
