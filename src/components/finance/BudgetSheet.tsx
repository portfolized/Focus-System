"use client";

import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { useEscape } from "@/lib/client/escape";
import { useToast } from "@/lib/client/toast";
import { ApiClientError } from "@/lib/client/api";
import { deleteBudget, saveBudget } from "@/lib/client/finance";
import { centsToInput, currencySymbol, parseMoney } from "@/lib/client/money";
import { EXPENSE_CATEGORIES, type BudgetDTO } from "@/lib/shared/types";

/** Set, change or remove the monthly limit of one spending category. */
export default function BudgetSheet({
  budget,
  budgets,
  currency,
  onClose,
}: {
  budget: BudgetDTO | null;
  budgets: BudgetDTO[];
  currency: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const taken = new Set(budgets.map((b) => b.category));
  const free = EXPENSE_CATEGORIES.filter((c) => !taken.has(c));
  const [category, setCategory] = useState(budget?.category ?? free[0] ?? EXPENSE_CATEGORIES[0]);
  const [limit, setLimit] = useState(budget ? centsToInput(budget.monthlyLimit) : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEscape(onClose);

  const run = async (fn: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      toast(done, "success");
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const cents = parseMoney(limit);
    if (!cents) return setError("Enter a monthly limit, like 300");
    run(() => saveBudget(category, cents), budget ? "Budget saved" : "Budget set");
  };

  const options = budget ? [budget.category, ...free.filter((c) => c !== budget.category)] : free;

  return (
    <div className="modal-overlay fin-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal-sm fin-sheet" role="dialog" aria-modal="true" aria-labelledby="budget-title">
        <div className="modal-head">
          <h3 id="budget-title">{budget ? `${budget.category} budget` : "Set a budget"}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        {!budget && (
          <div className="field">
            <label htmlFor="budget-cat">Category</label>
            <select id="budget-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
              {options.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor="budget-limit">Monthly limit</label>
          <div className="money-input">
            <span aria-hidden="true">{currencySymbol(currency)}</span>
            <input
              id="budget-limit"
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
            />
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          {budget && (
            <button type="button" className="btn btn-ghost danger-text" onClick={() => run(() => deleteBudget(budget.id), "Budget removed")} disabled={busy}>
              <Trash2 /> Remove
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy || (!budget && !options.length)}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
