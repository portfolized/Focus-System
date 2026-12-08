"use client";

import { useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Banknote,
  CalendarDays,
  ChartSpline,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  HandCoins,
  Landmark,
  PieChart,
  PiggyBank,
  Plus,
  Receipt,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { BigMoney, DeltaPill, EmptyLine, useCountUp } from "@/components/Viz";
import { useStore } from "@/lib/client/store";
import { useMounted } from "@/lib/client/clock";
import { usePref } from "@/lib/client/prefs";
import { ACCOUNT_TYPE_LABELS, monthLabel, shiftMonth, useFinance } from "@/lib/client/finance";
import { formatDelta, formatMoney, formatMoneyCompact, formatPct } from "@/lib/client/money";
import { fmtDateShort } from "@/lib/shared/logic";
import type { AccountType, BudgetDTO, FinanceAccountDTO, FinanceSummaryDTO, InvestmentDTO, TransactionDTO } from "@/lib/shared/types";
import TxSheet from "@/components/finance/TxSheet";
import AccountSheet from "@/components/finance/AccountSheet";
import BudgetSheet from "@/components/finance/BudgetSheet";
import Transactions from "@/components/finance/Transactions";
import { budgetState, CategoryBars, DailyChart, TrendChart } from "@/components/finance/Charts";
import { CURRENCY_CHOSEN, CurrencyChoice } from "@/components/finance/CurrencyPicker";
import SavingsTab, { type SavingsSheet } from "@/components/finance/SavingsTab";
import InvestmentsTab from "@/components/finance/InvestmentsTab";
import GoalSheet from "@/components/finance/GoalSheet";
import MoveSheet from "@/components/finance/MoveSheet";
import DistributeSheet from "@/components/finance/DistributeSheet";
import InvestmentSheet from "@/components/finance/InvestmentSheet";

type Sheet =
  | { kind: "tx"; tx: TransactionDTO | null }
  | { kind: "account"; account: FinanceAccountDTO | null }
  | { kind: "budget"; budget: BudgetDTO | null }
  | { kind: "investment"; investment: InvestmentDTO | null }
  | SavingsSheet
  | null;

type Tab = "overview" | "savings" | "investments";
const TABS: { id: Tab; label: string; icon: typeof Wallet }[] = [
  { id: "overview", label: "Overview", icon: Wallet },
  { id: "savings", label: "Savings", icon: PiggyBank },
  { id: "investments", label: "Investments", icon: TrendingUp },
];

const ACCOUNT_ICONS: Record<AccountType, typeof Wallet> = {
  cash: Banknote,
  bank: Landmark,
  card: CreditCard,
  savings: PiggyBank,
  investment: TrendingUp,
  loan: HandCoins,
};

/**
 * Finance. Overview: net worth, this month in numbers, where the money went, accounts, budgets,
 * transactions. Savings: goals and what is free to spend. Investments: holdings and their gain.
 */
export default function FinancePage() {
  const { data, today } = useStore();
  const thisMonth = today.slice(0, 7);
  const [picked, setPicked] = useState<string | null>(null);
  const month = picked && picked <= thisMonth ? picked : thisMonth;
  const fin = useFinance(month);
  const s = fin.data;
  const currency = s?.currency || data.user.settings.currency || "USD";
  const [sheet, setSheet] = useState<Sheet>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const mounted = useMounted();
  const close = () => setSheet(null);

  const empty =
    !!s &&
    !s.accounts.length &&
    !s.budgets.length &&
    !s.transactions.length &&
    !s.plan.goals.length &&
    !s.portfolio.holdings.length &&
    s.trend.every((t) => !t.income && !t.expense);

  return (
    <div className="page finance-page">
      <div className="fin-top">
        <h1>Finance</h1>
        <div className="fin-top-actions">
          {tab === "overview" && (
          <div className="month-switch">
            <button type="button" className="icon-btn" onClick={() => setPicked(shiftMonth(month, -1))} aria-label="Previous month">
              <ChevronLeft />
            </button>
            <span className="month-label" aria-live="polite">
              {mounted ? monthLabel(month) : month}
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setPicked(shiftMonth(month, 1))}
              disabled={month >= thisMonth}
              aria-label="Next month"
            >
              <ChevronRight />
            </button>
          </div>
          )}
          {tab === "overview" ? (
            <button type="button" className="btn btn-primary" onClick={() => setSheet({ kind: "tx", tx: null })}>
              <Plus aria-hidden="true" /> Add
            </button>
          ) : tab === "savings" ? (
            <button type="button" className="btn btn-primary" onClick={() => setSheet({ kind: "goal", goal: null })}>
              <Plus aria-hidden="true" /> New goal
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => setSheet({ kind: "investment", investment: null })}>
              <Plus aria-hidden="true" /> Add investment
            </button>
          )}
        </div>
      </div>

      <div className="segmented fin-tabs" role="tablist" aria-label="Finance sections">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "active" : ""} onClick={() => setTab(t.id)}>
            <t.icon aria-hidden="true" /> {t.label}
          </button>
        ))}
      </div>

      {!s && fin.error ? (
        <div className="empty-note">
          <p>Couldn&apos;t load your money.</p>
          <span>{fin.error}</span>
          <button type="button" className="btn btn-secondary btn-sm fin-retry" onClick={fin.reload}>
            Try again
          </button>
        </div>
      ) : !s ? (
        <FinanceSkeleton />
      ) : tab === "savings" ? (
        <SavingsTab plan={s.plan} currency={currency} onSheet={setSheet} onAddAccount={() => setSheet({ kind: "account", account: null })} />
      ) : tab === "investments" ? (
        <InvestmentsTab portfolio={s.portfolio} currency={currency} onEdit={(investment) => setSheet({ kind: "investment", investment })} />
      ) : empty ? (
        <EmptyState
          currency={currency}
          onAddTx={() => setSheet({ kind: "tx", tx: null })}
          onAddAccount={() => setSheet({ kind: "account", account: null })}
        />
      ) : (
        <FinanceBody
          s={s}
          month={month}
          thisMonth={thisMonth}
          today={today}
          currency={currency}
          onPickMonth={setPicked}
          onSheet={setSheet}
          onTab={setTab}
        />
      )}

      {sheet?.kind === "tx" && <TxSheet tx={sheet.tx} accounts={s?.accounts ?? []} currency={currency} onClose={close} />}
      {sheet?.kind === "account" && <AccountSheet account={sheet.account} currency={currency} onClose={close} />}
      {sheet?.kind === "budget" && <BudgetSheet budget={sheet.budget} budgets={s?.budgets ?? []} currency={currency} onClose={close} />}
      {sheet?.kind === "goal" && <GoalSheet goal={sheet.goal} currency={currency} today={today} onClose={close} />}
      {sheet?.kind === "move" && s && <MoveSheet goal={sheet.goal} out={sheet.out} spendable={s.plan.spendable} currency={currency} onClose={close} />}
      {sheet?.kind === "distribute" && s && <DistributeSheet plan={s.plan} currency={currency} onClose={close} />}
      {sheet?.kind === "investment" && <InvestmentSheet investment={sheet.investment} currency={currency} onClose={close} />}
    </div>
  );
}

function FinanceBody({
  s,
  month,
  thisMonth,
  today,
  currency,
  onPickMonth,
  onSheet,
  onTab,
}: {
  s: FinanceSummaryDTO;
  month: string;
  thisMonth: string;
  today: string;
  currency: string;
  onPickMonth: (m: string) => void;
  onSheet: (sheet: Sheet) => void;
  onTab: (tab: Tab) => void;
}) {
  const t = s.totals;
  const plan = s.plan;
  const openGoals = plan.goals.filter((g) => !g.archived).length;
  const money = (c: number) => formatMoney(c, currency);
  const compact = (c: number) => formatMoneyCompact(c, currency);
  const [showArchived, setShowArchived] = useState(false);
  const isCurrent = month === thisMonth;
  const monthName = new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString(undefined, { month: "long" });
  const activeAccounts = s.accounts.filter((a) => !a.archived);
  const archived = s.accounts.filter((a) => a.archived);
  const spentBy = new Map(s.byCategory.map((c) => [c.category, c.amount]));
  const budgetUsed = t.budgetTotal > 0 ? t.budgetSpent / t.budgetTotal : 0;

  const netWorth = useCountUp(t.netWorth);
  const tiles: { label: string; value: string; sub: string; state?: string; pill?: ReactNode }[] = [
    {
      label: "Income",
      value: compact(t.income),
      sub: `last month ${compact(t.prevIncome)}`,
      pill: <DeltaPill current={t.income} prev={t.prevIncome} upIsGood title="vs last month" />,
    },
    {
      label: "Spent",
      value: compact(t.expense),
      sub: `last month ${compact(t.prevExpense)}`,
      pill: <DeltaPill current={t.expense} prev={t.prevExpense} upIsGood={false} title="vs last month" />,
    },
    { label: "Saved", value: compact(t.net), sub: t.net < 0 ? "more out than in" : "income minus spent" },
    {
      label: "Savings rate",
      value: t.savingsRate == null ? "—" : formatPct(t.savingsRate),
      sub: t.savingsRate == null ? "no income yet" : "of income kept",
    },
    { label: "Daily average", value: compact(t.dailyAvgExpense), sub: "spent per day" },
    {
      label: "Projected",
      value: compact(t.projectedExpense),
      sub: isCurrent ? (t.avgMonthlyExpense ? `by month end · usual ${compact(t.avgMonthlyExpense)}` : "by month end") : "month total",
    },
    {
      label: "vs last month",
      value: formatDelta(t.expense, t.prevExpense) ?? "—",
      state: t.prevExpense ? (t.expense > t.prevExpense ? "up" : t.expense < t.prevExpense ? "down" : "") : "",
      sub: t.prevExpense ? (isCurrent ? "spending so far" : "spending") : "nothing to compare",
    },
  ];
  if (s.budgets.length) {
    tiles.push({
      label: "Budget used",
      value: formatPct(budgetUsed),
      sub: `${compact(t.budgetSpent)} of ${compact(t.budgetTotal)}`,
      state: budgetState(t.budgetSpent, t.budgetTotal),
    });
  }

  return (
    <>
      <section className="hero fin-hero" aria-labelledby="nw-label">
        <span className="fin-hero-label" id="nw-label">
          <Wallet aria-hidden="true" /> Net worth
        </span>
        <strong className="fin-hero-value" aria-label={money(t.netWorth)}>
          <BigMoney text={money(netWorth)} />
        </strong>
        <span className="fin-hero-sub">
          <span>
            Assets <b>{money(t.assets)}</b>
          </span>
          <span>
            Owed <b>{money(t.liabilities)}</b>
          </span>
          {s.portfolio.value > 0 && (
            <span>
              Invested <b>{money(s.portfolio.value)}</b>
            </span>
          )}
        </span>
      </section>

      {(plan.hasMoneyAccounts || openGoals > 0) && (
        <button type="button" className={`free-card ${plan.spendable < 0 ? "short" : ""}`} onClick={() => onTab("savings")}>
          <span className="acc-icon" aria-hidden="true">
            <PiggyBank />
          </span>
          <span className="row-title">
            Free to spend
            <span className="row-meta">
              {openGoals
                ? `${money(plan.setAside)} set aside in ${openGoals} ${openGoals === 1 ? "goal" : "goals"}`
                : "Set money aside for your goals"}
            </span>
          </span>
          <strong>{money(plan.spendable)}</strong>
          <ChevronRight aria-hidden="true" />
        </button>
      )}

      <section className="fin-tiles" aria-label={`${monthName} in numbers`}>
        {tiles.map((x) => (
          <div key={x.label} className={`fin-tile ${x.state ?? ""}`}>
            <span className="tile-label">
              {x.label}
              {x.pill}
            </span>
            <strong>{x.value}</strong>
            <span className="tile-sub">{x.sub}</span>
          </div>
        ))}
      </section>

      <section className="block" aria-labelledby="cat-title">
        <h2 className="section-title" id="cat-title">
          <PieChart aria-hidden="true" /> Spending by category
        </h2>
        {s.byCategory.length ? (
          <CategoryBars rows={s.byCategory} currency={currency} />
        ) : (
          <EmptyLine
            icon={<PieChart />}
            action={
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSheet({ kind: "tx", tx: null })}>
                <Plus aria-hidden="true" /> Add expense
              </button>
            }
          >
            No spending in {monthName} yet.
          </EmptyLine>
        )}
      </section>

      <section className="block" aria-labelledby="trend-title">
        <div className="block-head">
          <h2 className="section-title" id="trend-title">
            <ChartSpline aria-hidden="true" /> 12-month trend
          </h2>
          <span className="legend fin-legend" aria-hidden="true">
            <i className="dot in" /> Income <i className="dot out" /> Spent
          </span>
        </div>
        <TrendChart trend={s.trend} month={month} currency={currency} onPick={onPickMonth} />
      </section>

      <section className="block" aria-labelledby="daily-title">
        <h2 className="section-title" id="daily-title">
          <CalendarDays aria-hidden="true" /> Daily spending
        </h2>
        <DailyChart daily={s.daily} average={t.dailyAvgExpense} today={today} currency={currency} />
      </section>

      {s.topExpenses.length > 0 && (
        <section className="block" aria-labelledby="top-title">
          <h2 className="section-title" id="top-title">
            <Receipt aria-hidden="true" /> Top expenses
          </h2>
          <ol className="rows fin-rows">
            {s.topExpenses.slice(0, 5).map((x) => (
              <li key={x.id}>
                <button type="button" className="fin-row" onClick={() => onSheet({ kind: "tx", tx: x })}>
                  <span className="row-title">
                    {x.note || x.category}
                    <span className="row-meta">
                      {fmtDateShort(x.date)}
                      {x.note ? ` · ${x.category}` : ""}
                    </span>
                  </span>
                  <span className="fin-row-amount">{money(x.amount)}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="block" aria-labelledby="acc-head">
        <div className="block-head">
          <h2 className="section-title" id="acc-head">
            <Landmark aria-hidden="true" /> Accounts
          </h2>
          {activeAccounts.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSheet({ kind: "account", account: null })}>
              <Plus aria-hidden="true" /> Add account
            </button>
          )}
        </div>
        {activeAccounts.length === 0 && (
          <EmptyLine
            icon={<Landmark />}
            action={
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSheet({ kind: "account", account: null })}>
                <Plus aria-hidden="true" /> Add account
              </button>
            }
          >
            Add your bank, cash or card to see balances and net worth.
          </EmptyLine>
        )}
        {activeAccounts.length > 0 && <AccountRows accounts={activeAccounts} money={money} onEdit={(a) => onSheet({ kind: "account", account: a })} />}
        {archived.length > 0 && (
          <>
            <button type="button" className="text-btn" onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived}>
              {showArchived ? "Hide archived" : `Show archived (${archived.length})`}
            </button>
            {showArchived && (
              <AccountRows accounts={archived} money={money} onEdit={(a) => onSheet({ kind: "account", account: a })} muted />
            )}
          </>
        )}
      </section>

      <section className="block" aria-labelledby="budget-head">
        <div className="block-head">
          <h2 className="section-title" id="budget-head">
            <Target aria-hidden="true" /> Budgets
          </h2>
          {s.budgets.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSheet({ kind: "budget", budget: null })}>
              <Plus aria-hidden="true" /> Set a budget
            </button>
          )}
        </div>
        {s.budgets.length === 0 ? (
          <EmptyLine
            icon={<Target />}
            action={
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSheet({ kind: "budget", budget: null })}>
                <Plus aria-hidden="true" /> Set a budget
              </button>
            }
          >
            Set a monthly limit for a category to see how much is left.
          </EmptyLine>
        ) : (
          <ul className="rows fin-rows">
            {s.budgets.map((b) => {
              const spent = spentBy.get(b.category) ?? 0;
              const state = budgetState(spent, b.monthlyLimit);
              const left = b.monthlyLimit - spent;
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    className="fin-row budget-row"
                    onClick={() => onSheet({ kind: "budget", budget: b })}
                    aria-label={`${b.category} budget: ${money(spent)} of ${money(b.monthlyLimit)}. Edit`}
                  >
                    <span className="row-title">
                      {b.category}
                      <span className={`cat-bar budget ${state}`} aria-hidden="true">
                        <i style={{ width: `${Math.min(100, (spent / b.monthlyLimit) * 100)}%` }} />
                      </span>
                    </span>
                    <span className="fin-row-amount">
                      {money(spent)} <small>of {money(b.monthlyLimit)}</small>
                      <span className={`row-meta ${state}`}>{left >= 0 ? `${money(left)} left` : `${money(-left)} over`}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="block" aria-labelledby="tx-head">
        <div className="block-head">
          <h2 className="section-title" id="tx-head">
            <ArrowLeftRight aria-hidden="true" /> Transactions <span className="count">{t.txCount}</span>
          </h2>
        </div>
        <Transactions monthTx={s.transactions} accounts={s.accounts} currency={currency} today={today} onEdit={(tx) => onSheet({ kind: "tx", tx })} onAdd={() => onSheet({ kind: "tx", tx: null })} />
      </section>

      <a className="text-link fin-export" href="/api/finance/export" download>
        <Download aria-hidden="true" /> Export CSV
      </a>
    </>
  );
}

function AccountRows({
  accounts,
  money,
  onEdit,
  muted = false,
}: {
  accounts: FinanceAccountDTO[];
  money: (c: number) => string;
  onEdit: (a: FinanceAccountDTO) => void;
  muted?: boolean;
}) {
  return (
    <ul className={`rows fin-rows ${muted ? "archived" : ""}`}>
      {accounts.map((a) => {
        const Icon = ACCOUNT_ICONS[a.type] ?? Wallet;
        return (
          <li key={a.id}>
            <button type="button" className="fin-row" onClick={() => onEdit(a)} aria-label={`${a.name}: ${a.balance < 0 ? `${money(-a.balance)} owed` : money(a.balance)}. Edit`}>
              <span className="acc-icon" aria-hidden="true">
                <Icon />
              </span>
              <span className="row-title">
                {a.name}
                <span className="row-meta">
                  {ACCOUNT_TYPE_LABELS[a.type]}
                  {a.archived ? " · archived" : ""}
                </span>
              </span>
              <span className={`fin-row-amount ${a.balance < 0 ? "owed" : ""}`}>
                {a.balance < 0 ? (
                  <>
                    {money(-a.balance)} <small>owed</small>
                  </>
                ) : (
                  money(a.balance)
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function EmptyState({ currency, onAddTx, onAddAccount }: { currency: string; onAddTx: () => void; onAddAccount: () => void }) {
  const [chosen] = usePref<boolean>(CURRENCY_CHOSEN, false);
  // The server default is USD: ask once, unless another currency was already set (e.g. in the app).
  const ask = !chosen && currency === "USD";
  return (
    <section className="fin-empty" aria-labelledby="fin-empty-title">
      <span className="fin-empty-icon" aria-hidden="true">
        <Wallet />
      </span>
      <h2 id="fin-empty-title">Track your money</h2>
      <p>Log what comes in and what goes out. Your numbers, budgets and trends show up here.</p>
      {ask && <CurrencyChoice />}
      <div className="btn-row">
        <button type="button" className="btn btn-primary" onClick={onAddTx}>
          <Plus aria-hidden="true" /> Add transaction
        </button>
        <button type="button" className="btn btn-secondary" onClick={onAddAccount}>
          Add account
        </button>
      </div>
    </section>
  );
}

function FinanceSkeleton() {
  return (
    <div className="fin-skeleton" aria-busy="true" aria-label="Loading">
      <span className="sk sk-hero" />
      <div className="fin-tiles">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className="sk sk-tile" />
        ))}
      </div>
      <span className="sk sk-block" />
    </div>
  );
}
