"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, Trash2, X } from "lucide-react";
import { useEscape } from "@/lib/client/escape";
import { useToast } from "@/lib/client/toast";
import { useDialogs } from "@/lib/client/dialogs";
import { ApiClientError } from "@/lib/client/api";
import { createSavingsGoal, deleteSavingsGoal, SAVINGS_ICON_LABELS, updateSavingsGoal } from "@/lib/client/finance";
import { centsToInput, currencySymbol, formatMoney, parseMoney } from "@/lib/client/money";
import { SAVINGS_ICONS, type SavingsGoalDTO, type SavingsIcon } from "@/lib/shared/types";
import { SAVINGS_ICON_MAP } from "./planIcons";

/** Add or edit a savings goal. Target, date and monthly plan are all optional. */
export default function GoalSheet({
  goal: g,
  currency,
  today,
  onClose,
}: {
  goal: SavingsGoalDTO | null;
  currency: string;
  today: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const { confirm } = useDialogs();
  const [name, setName] = useState(g?.name ?? "");
  const [icon, setIcon] = useState<SavingsIcon>(g?.icon ?? "piggy");
  const [target, setTarget] = useState(g?.target ? centsToInput(g.target) : "");
  const [targetDate, setTargetDate] = useState(g?.targetDate ?? "");
  const [monthly, setMonthly] = useState(g?.monthlyPlan ? centsToInput(g.monthlyPlan) : "");
  const [initial, setInitial] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEscape(onClose);
  const symbol = currencySymbol(currency);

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

  /** "" → 0, a number → cents, anything else → null (invalid). */
  const optional = (v: string) => (v.trim() ? parseMoney(v) : 0);

  const save = () => {
    if (!name.trim()) return setError("Give the goal a name");
    const t = optional(target);
    const m = optional(monthly);
    const i = optional(initial);
    if (t === null || m === null || i === null) return setError("Enter amounts as numbers, like 5000");
    if (targetDate && !t) return setError("Add a target amount to go with the date");
    const input = { name: name.trim(), icon, target: t || null, targetDate: targetDate || null, monthlyPlan: m };
    if (g) run(() => updateSavingsGoal(g.id, input), "Goal saved");
    else run(() => createSavingsGoal({ ...input, initial: i }), "Goal added");
  };

  const remove = async () => {
    if (!g) return;
    const ok = await confirm({
      title: `Delete "${g.name}"?`,
      message: g.saved > 0 ? `The ${formatMoney(g.saved, currency)} in it becomes free to spend again.` : "This removes the goal and its history.",
      confirmLabel: "Delete goal",
      danger: true,
    });
    if (ok) run(() => deleteSavingsGoal(g.id), "Goal deleted");
  };

  return (
    <div className="modal-overlay fin-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal-sm fin-sheet" role="dialog" aria-modal="true" aria-labelledby="goal-title">
        <div className="modal-head">
          <h3 id="goal-title">{g ? "Edit goal" : "New savings goal"}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        <div className="field">
          <label htmlFor="goal-name">What are you saving for?</label>
          <input
            id="goal-name"
            autoFocus
            maxLength={60}
            placeholder="e.g. Emergency fund"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
          />
        </div>
        <div className="field">
          <span className="field-label" id="goal-icon-label">
            Icon
          </span>
          <div className="icon-pick" role="radiogroup" aria-labelledby="goal-icon-label">
            {SAVINGS_ICONS.map((k) => {
              const Icon = SAVINGS_ICON_MAP[k];
              return (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={icon === k}
                  aria-label={SAVINGS_ICON_LABELS[k]}
                  title={SAVINGS_ICON_LABELS[k]}
                  className={icon === k ? "active" : ""}
                  onClick={() => setIcon(k)}
                >
                  <Icon aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
        <div className="field-pair">
          <div className="field">
            <label htmlFor="goal-target">Target (optional)</label>
            <div className="money-input">
              <span aria-hidden="true">{symbol}</span>
              <input id="goal-target" inputMode="decimal" autoComplete="off" placeholder="0.00" value={target} onChange={(e) => setTarget(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="goal-date">Reach it by (optional)</label>
            <input id="goal-date" type="date" min={today} value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="goal-monthly">Plan to add each month (optional)</label>
          <div className="money-input">
            <span aria-hidden="true">{symbol}</span>
            <input id="goal-monthly" inputMode="decimal" autoComplete="off" placeholder="0.00" value={monthly} onChange={(e) => setMonthly(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
          </div>
          <small>Used to fill in &quot;Divide my money&quot; and to tell you when you&apos;ll get there.</small>
        </div>
        {!g && (
          <div className="field">
            <label htmlFor="goal-initial">Already saved for it (optional)</label>
            <div className="money-input">
              <span aria-hidden="true">{symbol}</span>
              <input id="goal-initial" inputMode="decimal" autoComplete="off" placeholder="0.00" value={initial} onChange={(e) => setInitial(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
            </div>
            <small>This comes off what is free to spend.</small>
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          {g && (
            <>
              <button type="button" className="icon-btn danger-hover" onClick={remove} aria-label="Delete goal" title="Delete goal" disabled={busy}>
                <Trash2 />
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                title={g.archived ? "Count its money as set aside again" : "Stop setting this money aside: it becomes free to spend"}
                onClick={() => run(() => updateSavingsGoal(g.id, { archived: !g.archived }), g.archived ? "Goal reopened" : "Goal closed")}
              >
                {g.archived ? <ArchiveRestore /> : <Archive />} {g.archived ? "Reopen" : "Close goal"}
              </button>
            </>
          )}
          <span className="spacer" />
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            {g ? "Save" : "Add goal"}
          </button>
        </div>
      </div>
    </div>
  );
}
