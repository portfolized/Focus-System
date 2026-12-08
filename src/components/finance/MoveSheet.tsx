"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useEscape } from "@/lib/client/escape";
import { useToast } from "@/lib/client/toast";
import { ApiClientError } from "@/lib/client/api";
import { moveSavings } from "@/lib/client/finance";
import { centsToInput, currencySymbol, formatMoney, parseMoney } from "@/lib/client/money";
import type { SavingsGoalDTO } from "@/lib/shared/types";

/** Put money into one goal, or take it out again. */
export default function MoveSheet({
  goal: g,
  out: startOut,
  spendable,
  currency,
  onClose,
}: {
  goal: SavingsGoalDTO;
  out: boolean;
  spendable: number;
  currency: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [out, setOut] = useState(startOut);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEscape(onClose);
  const money = (c: number) => formatMoney(c, currency);

  const cents = amount.trim() ? parseMoney(amount) : 0;
  const after = cents ? spendable + (out ? cents : -cents) : spendable;

  // Quick amounts: the monthly plan, what is left to the target, everything that is free.
  const quick: { label: string; cents: number }[] = [];
  if (out) {
    if (g.saved > 0) quick.push({ label: `All ${money(g.saved)}`, cents: g.saved });
  } else {
    if (g.monthlyPlan > 0) quick.push({ label: `Plan ${money(g.monthlyPlan)}`, cents: g.monthlyPlan });
    if (g.remaining > 0 && g.remaining !== g.monthlyPlan) quick.push({ label: `Rest ${money(g.remaining)}`, cents: g.remaining });
    if (spendable > 0 && spendable !== g.remaining && spendable !== g.monthlyPlan) quick.push({ label: `All free ${money(spendable)}`, cents: spendable });
  }

  const save = async () => {
    if (busy) return;
    if (!cents) return setError("Enter an amount, like 500");
    if (out && cents > g.saved) return setError(`Only ${money(g.saved)} is in this goal`);
    setBusy(true);
    try {
      await moveSavings(g.id, out ? -cents : cents, note.trim());
      toast(out ? `${money(cents)} taken out of ${g.name}` : `${money(cents)} set aside for ${g.name}`, "success");
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay fin-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal-sm fin-sheet" role="dialog" aria-modal="true" aria-labelledby="move-title">
        <div className="modal-head">
          <h3 id="move-title">{g.name}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        <div className="segmented fin-kind" role="group" aria-label="Direction">
          <button type="button" className={!out ? "active" : ""} aria-pressed={!out} onClick={() => setOut(false)}>
            Add money
          </button>
          <button type="button" className={out ? "active" : ""} aria-pressed={out} onClick={() => setOut(true)} disabled={g.saved <= 0}>
            Take out
          </button>
        </div>
        <div className="field">
          <label htmlFor="move-amount">Amount</label>
          <div className="money-input">
            <span aria-hidden="true">{currencySymbol(currency)}</span>
            <input
              id="move-amount"
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError("");
              }}
              onKeyDown={(e) => e.key === "Enter" && save()}
            />
          </div>
          {quick.length > 0 && (
            <div className="chip-row">
              {quick.map((q) => (
                <button key={q.label} type="button" className="chip-btn" onClick={() => setAmount(centsToInput(q.cents))}>
                  {q.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="field">
          <label htmlFor="move-note">Note (optional)</label>
          <input id="move-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
        </div>
        <p className={`move-after ${after < 0 ? "short" : ""}`} aria-live="polite">
          In this goal: <b>{money(g.saved)}</b> · Free to spend {cents ? "after this" : "now"}: <b>{money(after)}</b>
        </p>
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
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            {out ? "Take out" : "Add money"}
          </button>
        </div>
      </div>
    </div>
  );
}
