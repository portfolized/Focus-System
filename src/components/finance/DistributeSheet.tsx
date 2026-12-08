"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useEscape } from "@/lib/client/escape";
import { useToast } from "@/lib/client/toast";
import { ApiClientError } from "@/lib/client/api";
import { distributeSavings } from "@/lib/client/finance";
import { centsToInput, currencySymbol, formatMoney, parseMoney } from "@/lib/client/money";
import type { MoneyPlanDTO } from "@/lib/shared/types";
import { SAVINGS_ICON_MAP } from "./planIcons";

/**
 * Divide the free money over the savings goals in one go, by amount or by percent of what is free.
 * Whatever isn't given to a goal stays free to spend.
 */
export default function DistributeSheet({ plan, currency, onClose }: { plan: MoneyPlanDTO; currency: string; onClose: () => void }) {
  const toast = useToast();
  const goals = plan.goals.filter((g) => !g.archived);
  const [mode, setMode] = useState<"amount" | "percent">("amount");
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEscape(onClose);
  const money = (c: number) => formatMoney(c, currency);
  const free = Math.max(0, plan.spendable);

  /** What one row adds, in cents: null when it isn't a number. */
  const centsOf = (id: string): number | null => {
    const raw = (values[id] ?? "").trim();
    if (!raw) return 0;
    if (mode === "amount") return parseMoney(raw);
    const pct = Number(raw.replace(",", ".").replace("%", ""));
    return Number.isFinite(pct) && pct >= 0 ? Math.round((free * pct) / 100) : null;
  };
  const rows = goals.map((g) => ({ g, cents: centsOf(g.id) }));
  const invalid = rows.some((r) => r.cents === null);
  const total = rows.reduce((s, r) => s + (r.cents ?? 0), 0);
  const left = plan.spendable - total;
  const percentTotal = mode === "percent" ? goals.reduce((s, g) => s + (Number((values[g.id] ?? "").replace(",", ".").replace("%", "")) || 0), 0) : 0;

  const switchMode = (m: "amount" | "percent") => {
    if (m === mode) return;
    setMode(m);
    setValues({});
    setError("");
  };
  const set = (id: string, v: string) => {
    setValues((prev) => ({ ...prev, [id]: v }));
    setError("");
  };

  const fillPlans = () => {
    setMode("amount");
    setValues(Object.fromEntries(goals.filter((g) => g.monthlyPlan > 0 && g.status !== "done").map((g) => [g.id, centsToInput(g.monthlyPlan)])));
  };
  const splitEvenly = () => {
    const todo = goals.filter((g) => g.status !== "done");
    if (!todo.length || free <= 0) return;
    if (mode === "percent") {
      const each = Math.floor(100 / todo.length);
      setValues(Object.fromEntries(todo.map((g) => [g.id, String(each)])));
    } else {
      const each = Math.floor(free / todo.length / 100) * 100;
      setValues(Object.fromEntries(todo.map((g) => [g.id, centsToInput(each)])));
    }
  };

  const save = async () => {
    if (busy) return;
    if (invalid) return setError(mode === "amount" ? "Enter amounts as numbers, like 500" : "Enter percents as numbers, like 25");
    const moves = rows.filter((r) => (r.cents ?? 0) > 0).map((r) => ({ goalId: r.g.id, amount: r.cents! }));
    if (!moves.length) return setError("Give at least one goal some money");
    setBusy(true);
    try {
      await distributeSavings(moves);
      toast(`${money(total)} set aside in ${moves.length} ${moves.length === 1 ? "goal" : "goals"}`, "success");
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };

  const anyPlan = goals.some((g) => g.monthlyPlan > 0 && g.status !== "done");

  return (
    <div className="modal-overlay fin-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal fin-sheet dist-sheet" role="dialog" aria-modal="true" aria-labelledby="dist-title">
        <div className="modal-head">
          <h3 id="dist-title">Divide my money</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        <p className="dist-intro">
          You have <b>{money(plan.spendable)}</b> free. Give some to each goal; what you leave stays free to spend.
        </p>
        <div className="dist-tools">
          <div className="segmented segmented-sm" role="group" aria-label="Divide by">
            <button type="button" className={mode === "amount" ? "active" : ""} aria-pressed={mode === "amount"} onClick={() => switchMode("amount")}>
              Amount
            </button>
            <button type="button" className={mode === "percent" ? "active" : ""} aria-pressed={mode === "percent"} onClick={() => switchMode("percent")} disabled={free <= 0}>
              Percent
            </button>
          </div>
          <span className="spacer" />
          {anyPlan && (
            <button type="button" className="chip-btn" onClick={fillPlans}>
              Use monthly plans
            </button>
          )}
          <button type="button" className="chip-btn" onClick={splitEvenly} disabled={free <= 0}>
            Split evenly
          </button>
        </div>
        <ul className="dist-rows">
          {rows.map(({ g, cents }) => {
            const Icon = SAVINGS_ICON_MAP[g.icon];
            return (
              <li key={g.id}>
                <span className="acc-icon" aria-hidden="true">
                  <Icon />
                </span>
                <label htmlFor={`dist-${g.id}`} className="row-title">
                  {g.name}
                  <span className="row-meta">
                    {money(g.saved)}
                    {g.target != null ? ` of ${money(g.target)}` : " saved"}
                    {g.status === "done" ? " · reached" : g.monthlyPlan ? ` · plan ${money(g.monthlyPlan)}` : ""}
                    {mode === "percent" && cents ? ` · +${money(cents)}` : ""}
                  </span>
                </label>
                <div className={`money-input dist-input ${cents === null ? "bad" : ""}`}>
                  {mode === "amount" && <span aria-hidden="true">{currencySymbol(currency)}</span>}
                  <input
                    id={`dist-${g.id}`}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    value={values[g.id] ?? ""}
                    onChange={(e) => set(g.id, e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && save()}
                    aria-invalid={cents === null}
                  />
                  {mode === "percent" && <span aria-hidden="true">%</span>}
                </div>
              </li>
            );
          })}
        </ul>
        <dl className={`dist-total ${left < 0 ? "short" : ""}`} aria-live="polite">
          <div>
            <dt>Setting aside now{mode === "percent" && percentTotal ? ` (${Math.round(percentTotal)}%)` : ""}</dt>
            <dd>{money(total)}</dd>
          </div>
          <div className="total">
            <dt>{left < 0 ? "Over what you have by" : "Stays free to spend"}</dt>
            <dd>{money(Math.abs(left))}</dd>
          </div>
        </dl>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <span className="spacer" />
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy || total <= 0}>
            Set aside {total > 0 ? money(total) : ""}
          </button>
        </div>
      </div>
    </div>
  );
}
