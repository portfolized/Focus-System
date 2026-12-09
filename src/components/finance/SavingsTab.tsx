"use client";

import { useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, History, Landmark, PiggyBank, Plus, Split, Target, Undo2, Wallet } from "lucide-react";
import { BigMoney, EmptyLine, useCountUp } from "@/components/Viz";
import { useToast } from "@/lib/client/toast";
import { ApiClientError } from "@/lib/client/api";
import { monthLabel, SAVINGS_STATUS_LABELS, undoSavingsMove } from "@/lib/client/finance";
import { formatMoney, formatPct } from "@/lib/client/money";
import { fmtDateShort } from "@/lib/shared/logic";
import type { MoneyPlanDTO, SavingsGoalDTO } from "@/lib/shared/types";
import { SAVINGS_ICON_MAP } from "./planIcons";

export type SavingsSheet =
  | { kind: "goal"; goal: SavingsGoalDTO | null }
  | { kind: "move"; goal: SavingsGoalDTO; out: boolean }
  | { kind: "distribute" };

/**
 * Savings: what is free to spend once card bills and the money set aside are taken off, and the
 * goals that money is divided over.
 */
export default function SavingsTab({
  plan,
  currency,
  onSheet,
  onAddAccount,
}: {
  plan: MoneyPlanDTO;
  currency: string;
  onSheet: (s: SavingsSheet) => void;
  onAddAccount: () => void;
}) {
  const toast = useToast();
  const money = (c: number) => formatMoney(c, currency);
  const [showClosed, setShowClosed] = useState(false);
  const [undoing, setUndoing] = useState<string | null>(null);
  const open = plan.goals.filter((g) => !g.archived);
  const closed = plan.goals.filter((g) => g.archived);
  const nameOf = new Map(plan.goals.map((g) => [g.id, g.name]));
  const free = useCountUp(plan.spendable);
  const short = plan.spendable < 0;

  const undo = async (id: string) => {
    if (undoing) return;
    setUndoing(id);
    try {
      await undoSavingsMove(id);
      toast("Move undone", "success");
    } catch (err) {
      toast(err instanceof ApiClientError ? err.message : "Could not undo", "error");
    } finally {
      setUndoing(null);
    }
  };

  // The bar: one segment per goal, then card bills, then what is free.
  const total = Math.max(0, plan.money);
  const segs = total > 0 ? open.filter((g) => g.saved > 0).map((g) => ({ key: g.id, label: g.name, amount: g.saved })) : [];

  return (
    <>
      <section className={`hero fin-hero free-hero ${short ? "short" : ""}`} aria-labelledby="free-label">
        <span className="fin-hero-label" id="free-label">
          <Wallet aria-hidden="true" /> Free to spend
        </span>
        <strong className="fin-hero-value" aria-label={money(plan.spendable)}>
          <BigMoney text={money(free)} />
        </strong>
        <span className="fin-hero-sub">
          {short ? (
            <span>You&apos;ve set aside {money(-plan.spendable)} more than you have. Take some out of a goal.</span>
          ) : plan.hasMoneyAccounts ? (
            <span>
              About <b>{money(plan.perDay)}</b> a day for the {plan.daysLeft} {plan.daysLeft === 1 ? "day" : "days"} left this month
            </span>
          ) : (
            <span>Add your bank or cash account to see what you can spend.</span>
          )}
        </span>
        <div className="btn-row free-actions">
          <button type="button" className="btn btn-primary" onClick={() => onSheet({ kind: "distribute" })} disabled={!open.length}>
            <Split aria-hidden="true" /> Divide my money
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onSheet({ kind: "goal", goal: null })}>
            <Plus aria-hidden="true" /> New goal
          </button>
        </div>
      </section>

      <section className="block" aria-labelledby="split-title">
        <h2 className="section-title" id="split-title">
          <Split aria-hidden="true" /> Where your money is
        </h2>
        {!plan.hasMoneyAccounts ? (
          <EmptyLine
            icon={<Landmark />}
            action={
              <button type="button" className="btn btn-ghost btn-sm" onClick={onAddAccount}>
                <Plus aria-hidden="true" /> Add account
              </button>
            }
          >
            Add your bank, cash or savings account so we know how much money you have.
          </EmptyLine>
        ) : (
          <>
            {total > 0 && (
              <div
                className="split-bar"
                role="img"
                aria-label={`Of ${money(plan.money)}: ${money(plan.setAside)} set aside, ${money(plan.cardDebt)} for card bills, ${money(Math.max(0, plan.spendable))} free`}
              >
                {segs.map((sg, i) => (
                  <i key={sg.key} className="seg goal" style={{ flexGrow: sg.amount, opacity: 1 - (i % 4) * 0.17 }} title={`${sg.label}: ${money(sg.amount)}`} />
                ))}
                {plan.cardDebt > 0 && <i className="seg bills" style={{ flexGrow: plan.cardDebt }} title={`Card bills: ${money(plan.cardDebt)}`} />}
                {plan.spendable > 0 && <i className="seg free" style={{ flexGrow: plan.spendable }} title={`Free to spend: ${money(plan.spendable)}`} />}
              </div>
            )}
            <dl className="split-rows">
              <div>
                <dt>
                  <i className="dot all" aria-hidden="true" /> Your money <small>cash, bank and savings accounts</small>
                </dt>
                <dd>{money(plan.money)}</dd>
              </div>
              {plan.cardDebt > 0 && (
                <div>
                  <dt>
                    <i className="dot bills" aria-hidden="true" /> Card bills <small>kept back to pay them</small>
                  </dt>
                  <dd>−{money(plan.cardDebt)}</dd>
                </div>
              )}
              <div>
                <dt>
                  <i className="dot goal" aria-hidden="true" /> Set aside{" "}
                  <small>
                    {open.length ? `in ${open.length} ${open.length === 1 ? "goal" : "goals"}` : "no goals yet"}
                  </small>
                </dt>
                <dd>−{money(plan.setAside)}</dd>
              </div>
              <div className={`total ${short ? "short" : ""}`}>
                <dt>
                  <i className="dot free" aria-hidden="true" /> Free to spend
                </dt>
                <dd>{money(plan.spendable)}</dd>
              </div>
            </dl>
          </>
        )}
      </section>

      <section className="block" aria-labelledby="goals-title">
        <div className="block-head">
          <h2 className="section-title" id="goals-title">
            <Target aria-hidden="true" /> Savings goals {open.length > 0 && <span className="count">{open.length}</span>}
          </h2>
          {open.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSheet({ kind: "goal", goal: null })}>
              <Plus aria-hidden="true" /> New goal
            </button>
          )}
        </div>
        {open.length > 0 && plan.monthlyPlanTotal > 0 && (
          <p className="plan-line">
            This month you&apos;ve set aside <b>{money(plan.savedThisMonth)}</b> of the <b>{money(plan.monthlyPlanTotal)}</b> you planned.
          </p>
        )}
        {open.length === 0 ? (
          <EmptyLine
            icon={<PiggyBank />}
            action={
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSheet({ kind: "goal", goal: null })}>
                <Plus aria-hidden="true" /> New goal
              </button>
            }
          >
            Make a goal for each thing you&apos;re saving for: an emergency fund, a trip, a new laptop. What you don&apos;t set aside
            stays free to spend.
          </EmptyLine>
        ) : (
          <ul className="goal-grid">
            {open.map((g) => (
              <GoalCard key={g.id} g={g} money={money} onSheet={onSheet} />
            ))}
          </ul>
        )}
        {closed.length > 0 && (
          <>
            <button type="button" className="text-btn" onClick={() => setShowClosed((v) => !v)} aria-expanded={showClosed}>
              {showClosed ? "Hide closed goals" : `Show closed goals (${closed.length})`}
            </button>
            {showClosed && (
              <ul className="rows fin-rows archived">
                {closed.map((g) => {
                  const Icon = SAVINGS_ICON_MAP[g.icon];
                  return (
                    <li key={g.id}>
                      <button type="button" className="fin-row" onClick={() => onSheet({ kind: "goal", goal: g })} aria-label={`${g.name}, closed. Edit`}>
                        <span className="acc-icon" aria-hidden="true">
                          <Icon />
                        </span>
                        <span className="row-title">
                          {g.name}
                          <span className="row-meta">Closed · its money is free again</span>
                        </span>
                        <span className="fin-row-amount">{money(g.saved)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>

      {plan.recentMoves.length > 0 && (
        <section className="block" aria-labelledby="moves-title">
          <h2 className="section-title" id="moves-title">
            <History aria-hidden="true" /> Recent moves
          </h2>
          <ul className="rows fin-rows move-rows">
            {plan.recentMoves.slice(0, 12).map((m) => (
              <li key={m.id}>
                <div className="fin-row">
                  <span className={`acc-icon ${m.amount > 0 ? "in" : "out"}`} aria-hidden="true">
                    {m.amount > 0 ? <ArrowDownToLine /> : <ArrowUpFromLine />}
                  </span>
                  <span className="row-title">
                    {nameOf.get(m.goalId) ?? "Goal"}
                    <span className="row-meta">
                      {fmtDateShort(m.date)} · {m.amount > 0 ? "set aside" : "taken out"}
                      {m.note ? ` · ${m.note}` : ""}
                    </span>
                  </span>
                  <span className={`fin-row-amount ${m.amount > 0 ? "in" : ""}`}>
                    {m.amount > 0 ? "+" : "−"}
                    {money(Math.abs(m.amount))}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => undo(m.id)}
                    disabled={undoing === m.id}
                    aria-label={`Undo: ${money(Math.abs(m.amount))} ${m.amount > 0 ? "into" : "out of"} ${nameOf.get(m.goalId) ?? "goal"}`}
                    title="Undo"
                  >
                    <Undo2 />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** One savings goal: saved, target, pace, and Add money / Take out. Also used on the Goals page. */
export function GoalCard({ g, money, onSheet }: { g: SavingsGoalDTO; money: (c: number) => string; onSheet: (s: SavingsSheet) => void }) {
  const Icon = SAVINGS_ICON_MAP[g.icon];
  const ratio = g.target ? Math.min(1, g.saved / g.target) : 0;
  const status = SAVINGS_STATUS_LABELS[g.status];

  // One line that says where it stands.
  let line: string;
  if (g.target == null) line = g.monthlyPlan ? `Plan ${money(g.monthlyPlan)} a month` : "No target, just a pot";
  else if (g.status === "done") line = "Target reached. Spend it, then close the goal.";
  else {
    const bits = [`${money(g.remaining)} to go`];
    if (g.targetDate) bits.push(`by ${fmtDateShort(g.targetDate)}`);
    if (g.neededPerMonth != null) bits.push(`needs ${money(g.neededPerMonth)} a month`);
    else if (g.projectedMonth) bits.push(`there by ${monthLabel(g.projectedMonth, "short")}`);
    line = bits.join(" · ");
  }

  return (
    <li className={`goal-card ${g.status}`}>
      <button type="button" className="goal-head" onClick={() => onSheet({ kind: "goal", goal: g })} aria-label={`${g.name}. Edit goal`}>
        <span className="acc-icon" aria-hidden="true">
          <Icon />
        </span>
        <span className="goal-name">{g.name}</span>
        {status && <span className={`goal-status ${g.status}`}>{status}</span>}
      </button>
      <div className="goal-amount">
        <strong>{money(g.saved)}</strong>
        {g.target != null && <span>of {money(g.target)}</span>}
        {g.target != null && <span className="goal-pct">{formatPct(ratio)}</span>}
      </div>
      {g.target != null && (
        <div
          className={`cat-bar budget goal-bar ${g.status === "behind" ? "warn" : ""}`}
          role="progressbar"
          aria-label={`${g.name} saved`}
          aria-valuenow={Math.round(ratio * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ width: `${Math.max(g.saved > 0 ? 2 : 0, ratio * 100)}%` }} />
        </div>
      )}
      <p className="goal-line">{line}</p>
      {g.monthlyPlan > 0 && g.status !== "done" && (
        <p className="goal-line muted">
          This month {money(g.savedThisMonth)} of {money(g.monthlyPlan)} planned
        </p>
      )}
      <div className="goal-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSheet({ kind: "move", goal: g, out: false })}>
          <Plus aria-hidden="true" /> Add money
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSheet({ kind: "move", goal: g, out: true })} disabled={g.saved <= 0}>
          Take out
        </button>
      </div>
    </li>
  );
}
