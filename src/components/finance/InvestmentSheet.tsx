"use client";

import { useState } from "react";
import { BadgeCheck, RotateCcw, Trash2, X } from "lucide-react";
import { useEscape } from "@/lib/client/escape";
import { useToast } from "@/lib/client/toast";
import { useDialogs } from "@/lib/client/dialogs";
import { ApiClientError } from "@/lib/client/api";
import { createInvestment, deleteInvestment, INVESTMENT_TYPE_LABELS, updateInvestment } from "@/lib/client/finance";
import { centsToInput, currencySymbol, parseMoney } from "@/lib/client/money";
import { INVESTMENT_TYPES, type InvestmentDTO, type InvestmentType } from "@/lib/shared/types";

/** Add or edit one investment. "Worth now" is typed in by hand and can be updated any time. */
export default function InvestmentSheet({
  investment: h,
  currency,
  onClose,
}: {
  investment: InvestmentDTO | null;
  currency: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const { confirm } = useDialogs();
  const [name, setName] = useState(h?.name ?? "");
  const [type, setType] = useState<InvestmentType>(h?.type ?? "stocks");
  const [symbol, setSymbol] = useState(h?.symbol ?? "");
  const [quantity, setQuantity] = useState(h?.quantity != null ? String(h.quantity) : "");
  const [invested, setInvested] = useState(h ? centsToInput(h.invested) : "");
  const [value, setValue] = useState(h ? centsToInput(h.value) : "");
  const [note, setNote] = useState(h?.note ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEscape(onClose);
  const symbolSign = currencySymbol(currency);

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
    if (!name.trim()) return setError("Give the investment a name");
    const paid = invested.trim() ? parseMoney(invested) : 0;
    if (paid === null) return setError("Enter what you paid in as a number, like 10000");
    const worth = value.trim() ? parseMoney(value) : paid;
    if (worth === null) return setError("Enter what it's worth now as a number");
    const qty = quantity.trim() ? Number(quantity.replace(",", ".")) : null;
    if (qty !== null && (!Number.isFinite(qty) || qty < 0)) return setError("Enter the units as a number, like 12.5");
    const input = { name: name.trim(), type, symbol: symbol.trim(), quantity: qty, invested: paid, value: worth, note: note.trim() };
    if (h) run(() => updateInvestment(h.id, input), "Investment saved");
    else run(() => createInvestment(input), "Investment added");
  };

  const remove = async () => {
    if (!h) return;
    const ok = await confirm({
      title: `Delete "${h.name}"?`,
      message: "It leaves your net worth. If you sold it, mark it as sold instead to keep the record.",
      confirmLabel: "Delete investment",
      danger: true,
    });
    if (ok) run(() => deleteInvestment(h.id), "Investment deleted");
  };

  return (
    <div className="modal-overlay fin-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal-sm fin-sheet" role="dialog" aria-modal="true" aria-labelledby="inv-title">
        <div className="modal-head">
          <h3 id="inv-title">{h ? "Edit investment" : "Add investment"}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        <div className="field">
          <label htmlFor="inv-name">Name</label>
          <input id="inv-name" autoFocus maxLength={60} placeholder="e.g. Index fund" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
        </div>
        <div className="field">
          <label htmlFor="inv-type">Type</label>
          <select id="inv-type" value={type} onChange={(e) => setType(e.target.value as InvestmentType)}>
            {INVESTMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {INVESTMENT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="field-pair">
          <div className="field">
            <label htmlFor="inv-paid">Paid in</label>
            <div className="money-input">
              <span aria-hidden="true">{symbolSign}</span>
              <input id="inv-paid" inputMode="decimal" autoComplete="off" placeholder="0.00" value={invested} onChange={(e) => setInvested(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="inv-value">Worth now</label>
            <div className="money-input">
              <span aria-hidden="true">{symbolSign}</span>
              <input id="inv-value" inputMode="decimal" autoComplete="off" placeholder="same as paid" value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
            </div>
          </div>
        </div>
        <div className="field-pair">
          <div className="field">
            <label htmlFor="inv-symbol">Symbol (optional)</label>
            <input id="inv-symbol" maxLength={20} placeholder="e.g. NABIL" value={symbol} onChange={(e) => setSymbol(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="inv-qty">Units (optional)</label>
            <input id="inv-qty" inputMode="decimal" autoComplete="off" placeholder="e.g. 10" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="inv-note">Note (optional)</label>
          <input id="inv-note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
          <small>Update &quot;Worth now&quot; whenever the price changes to see your gain or loss.</small>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          {h && (
            <>
              <button type="button" className="icon-btn danger-hover" onClick={remove} aria-label="Delete investment" title="Delete investment" disabled={busy}>
                <Trash2 />
              </button>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(() => updateInvestment(h.id, { sold: !h.sold }), h.sold ? "Marked as held" : "Marked as sold")}>
                {h.sold ? <RotateCcw /> : <BadgeCheck />} {h.sold ? "Still held" : "Mark sold"}
              </button>
            </>
          )}
          <span className="spacer" />
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            {h ? "Save" : "Add investment"}
          </button>
        </div>
      </div>
    </div>
  );
}
