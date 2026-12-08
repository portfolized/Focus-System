"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { api, ApiClientError } from "./api";
import { pad2, toDateStr } from "@/lib/shared/logic";
import type {
  AccountType,
  BudgetDTO,
  FinanceAccountDTO,
  FinanceSummaryDTO,
  InvestmentType,
  MoneyPlanDTO,
  PortfolioDTO,
  SavingsIcon,
  SavingsStatus,
  TransactionDTO,
  TxKind,
} from "@/lib/shared/types";

/**
 * Finance data: one GET /api/finance?month= summary per month, kept in a small shared cache so
 * the Finance page, the Dashboard and the Ask AI actions all see the same numbers. Every write
 * goes through the helpers below and refreshes the cached months afterwards.
 */

export interface FinanceEntry {
  data: FinanceSummaryDTO | null;
  loading: boolean;
  error: string | null;
}

const EMPTY: FinanceEntry = { data: null, loading: true, error: null };
const entries = new Map<string, FinanceEntry>();
const stale = new Set<string>();
const inflight = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
/** Months currently on screen (mounted useFinance hooks). */
const watched = new Map<string, number>();

function emit() {
  listeners.forEach((l) => l());
}

function setEntry(month: string, patch: Partial<FinanceEntry>) {
  entries.set(month, { ...(entries.get(month) ?? EMPTY), ...patch });
  emit();
}

function load(month: string) {
  const running = inflight.get(month);
  if (running) return running;
  stale.delete(month);
  setEntry(month, { loading: true });
  const p = api<FinanceSummaryDTO>(`/api/finance?month=${month}`)
    .then((data) => setEntry(month, { data, loading: false, error: null }))
    .catch((err) => setEntry(month, { loading: false, error: err instanceof ApiClientError ? err.message : "Could not load" }))
    .finally(() => {
      inflight.delete(month);
      // A write landed while this request was running: fetch again.
      if (stale.has(month) && (watched.get(month) ?? 0) > 0) load(month);
    });
  inflight.set(month, p);
  return p;
}

let version = 0;

/** Marks every cached month as out of date and reloads the ones on screen. */
export function invalidateFinance() {
  version++;
  emit();
  for (const m of entries.keys()) stale.add(m);
  watched.forEach((count, m) => {
    if (count > 0 && !inflight.has(m)) load(m);
  });
}

/** The summary for one month (YYYY-MM), loaded on first use and kept fresh after writes. */
export function useFinance(month: string | null) {
  const entry = useSyncExternalStore(
    subscribe,
    () => (month ? (entries.get(month) ?? EMPTY) : EMPTY),
    () => EMPTY,
  );
  useEffect(() => {
    if (!month) return;
    watched.set(month, (watched.get(month) ?? 0) + 1);
    const e = entries.get(month);
    if (!e || stale.has(month) || (!e.data && !e.loading)) load(month);
    return () => {
      watched.set(month, (watched.get(month) ?? 1) - 1);
    };
  }, [month]);
  const reload = useCallback(() => {
    if (month) load(month);
  }, [month]);
  return { ...entry, reload };
}

/** Bumps after every finance write: lets other views (search results) refetch. */
export function useFinanceVersion() {
  return useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

// ---------------------------------------------------------------- writes

export interface TxInput {
  kind: TxKind;
  amount: number;
  category: string;
  note: string;
  date: string;
  accountId: string | null;
  toAccountId: string | null;
}

async function write<T>(run: () => Promise<T>) {
  const out = await run();
  invalidateFinance();
  return out;
}

export function createTransaction(input: TxInput) {
  return write(() => api<{ transaction: TransactionDTO }>("/api/finance/transactions", { method: "POST", body: input }));
}

export function updateTransaction(id: string, patch: Partial<TxInput>) {
  return write(() =>
    api<{ transaction: TransactionDTO }>(`/api/finance/transactions/${id}`, { method: "PATCH", body: patch }),
  );
}

export function deleteTransaction(id: string) {
  return write(() => api(`/api/finance/transactions/${id}`, { method: "DELETE" }));
}

export function createAccount(input: { name: string; type: AccountType; openingBalance: number }) {
  return write(() => api<{ account: FinanceAccountDTO }>("/api/finance/accounts", { method: "POST", body: input }));
}

export function updateAccount(
  id: string,
  patch: Partial<{ name: string; type: AccountType; openingBalance: number; archived: boolean; sortOrder: number }>,
) {
  return write(() => api<{ account: FinanceAccountDTO }>(`/api/finance/accounts/${id}`, { method: "PATCH", body: patch }));
}

export function deleteAccount(id: string) {
  return write(() => api(`/api/finance/accounts/${id}`, { method: "DELETE" }));
}

export function saveBudget(category: string, monthlyLimit: number) {
  return write(() => api<{ budget: BudgetDTO }>("/api/finance/budgets", { method: "PUT", body: { category, monthlyLimit } }));
}

export function deleteBudget(id: string) {
  return write(() => api(`/api/finance/budgets/${id}`, { method: "DELETE" }));
}

/** Search / filter across every month. */
export async function searchTransactions(params: { q?: string; kind?: TxKind | ""; limit?: number }) {
  const qs = new URLSearchParams();
  if (params.q) qs.set("q", params.q);
  if (params.kind) qs.set("kind", params.kind);
  qs.set("limit", String(params.limit ?? 200));
  const r = await api<{ transactions: TransactionDTO[] }>(`/api/finance/transactions?${qs}`);
  return r.transactions;
}

// ---------------------------------------------------------------- dates

/** The device's current month, "2026-12". */
export function currentMonth() {
  return toDateStr().slice(0, 7);
}

export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const i = y * 12 + (m - 1) + by;
  return `${Math.floor(i / 12)}-${pad2((i % 12) + 1)}`;
}

/** "2026-12" → "December 2026". */
export function monthLabel(month: string, style: "long" | "short" = "long") {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: style, year: "numeric" });
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: "Cash",
  bank: "Bank",
  card: "Card",
  savings: "Savings",
  investment: "Investment",
  loan: "Loan",
};

// ---------------------------------------------------------------- savings goals

export interface GoalInput {
  name: string;
  icon: SavingsIcon;
  target: number | null;
  targetDate: string | null;
  monthlyPlan: number;
}

export function createSavingsGoal(input: GoalInput & { initial: number }) {
  return write(() => api<{ id: string; plan: MoneyPlanDTO }>("/api/finance/savings", { method: "POST", body: input }));
}

export function updateSavingsGoal(id: string, patch: Partial<GoalInput & { archived: boolean; sortOrder: number }>) {
  return write(() => api<{ plan: MoneyPlanDTO }>(`/api/finance/savings/${id}`, { method: "PATCH", body: patch }));
}

export function deleteSavingsGoal(id: string) {
  return write(() => api(`/api/finance/savings/${id}`, { method: "DELETE" }));
}

/** Positive = put money in, negative = take it out. */
export function moveSavings(goalId: string, amount: number, note = "") {
  return write(() => api<{ plan: MoneyPlanDTO }>(`/api/finance/savings/${goalId}/move`, { method: "POST", body: { amount, note } }));
}

/** Divide money over several goals in one go. */
export function distributeSavings(moves: { goalId: string; amount: number }[]) {
  return write(() => api<{ plan: MoneyPlanDTO }>("/api/finance/savings/distribute", { method: "POST", body: { moves } }));
}

export function undoSavingsMove(id: string) {
  return write(() => api(`/api/finance/savings/moves/${id}`, { method: "DELETE" }));
}

// ---------------------------------------------------------------- investments

export interface InvestmentInput {
  name: string;
  type: InvestmentType;
  symbol: string;
  quantity: number | null;
  invested: number;
  value: number;
  note: string;
}

export function createInvestment(input: InvestmentInput) {
  return write(() => api<{ id: string; portfolio: PortfolioDTO }>("/api/finance/investments", { method: "POST", body: input }));
}

export function updateInvestment(id: string, patch: Partial<InvestmentInput & { sold: boolean }>) {
  return write(() => api<{ portfolio: PortfolioDTO }>(`/api/finance/investments/${id}`, { method: "PATCH", body: patch }));
}

export function deleteInvestment(id: string) {
  return write(() => api(`/api/finance/investments/${id}`, { method: "DELETE" }));
}

export const INVESTMENT_TYPE_LABELS: Record<InvestmentType, string> = {
  stocks: "Stocks",
  funds: "Mutual funds",
  crypto: "Crypto",
  gold: "Gold",
  deposit: "Fixed deposit",
  property: "Property",
  retirement: "Retirement",
  bonds: "Bonds",
  other: "Other",
};

export const SAVINGS_ICON_LABELS: Record<SavingsIcon, string> = {
  piggy: "Savings",
  shield: "Emergency",
  home: "Home",
  car: "Car",
  plane: "Travel",
  laptop: "Gadget",
  school: "Education",
  gift: "Gift",
  heart: "Family",
  star: "Dream",
};

export const SAVINGS_STATUS_LABELS: Record<SavingsStatus, string> = {
  done: "Reached",
  on_track: "On track",
  behind: "Behind",
  none: "",
};
