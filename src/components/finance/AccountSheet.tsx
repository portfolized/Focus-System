"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, Trash2, X } from "lucide-react";
import { useEscape } from "@/lib/client/escape";
import { useToast } from "@/lib/client/toast";
import { useDialogs } from "@/lib/client/dialogs";
import { ApiClientError } from "@/lib/client/api";
import { ACCOUNT_TYPE_LABELS, createAccount, deleteAccount, updateAccount } from "@/lib/client/finance";
import { centsToInput, currencySymbol, parseMoney } from "@/lib/client/money";
import { ACCOUNT_TYPES, LIABILITY_TYPES, type AccountType, type FinanceAccountDTO } from "@/lib/shared/types";

const isDebt = (t: AccountType) => LIABILITY_TYPES.includes(t);

/**
 * Add or edit an account. For cards and loans the user types what they owe as a positive number;
 * it is stored as a negative opening balance.
 */
export default function AccountSheet({
  account: a,
  currency,
  onClose,
}: {
  account: FinanceAccountDTO | null;
  currency: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const { confirm } = useDialogs();
  const [name, setName] = useState(a?.name ?? "");
  const [type, setType] = useState<AccountType>(a?.type ?? "bank");
  const [opening, setOpening] = useState(a ? centsToInput(isDebt(a.type) ? -a.openingBalance : a.openingBalance) : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEscape(onClose);

  const debt = isDebt(type);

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
    if (!name.trim()) return setError("Give the account a name");
    const cents = opening.trim() ? parseMoney(opening, { allowNegative: true }) : 0;
    if (cents === null) return setError("Enter the balance as a number, like 250.00");
    const openingBalance = debt ? -cents : cents;
    if (a) run(() => updateAccount(a.id, { name: name.trim(), type, openingBalance }), "Account saved");
    else run(() => createAccount({ name: name.trim(), type, openingBalance }), "Account added");
  };

  const remove = async () => {
    if (!a) return;
    const ok = await confirm({
      title: `Delete "${a.name}"?`,
      message: "Its transactions are kept, without an account. To just hide it, archive it instead.",
      confirmLabel: "Delete account",
      danger: true,
    });
    if (ok) run(() => deleteAccount(a.id), "Account deleted");
  };

  return (
    <div className="modal-overlay fin-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal-sm fin-sheet" role="dialog" aria-modal="true" aria-labelledby="acc-title">
        <div className="modal-head">
          <h3 id="acc-title">{a ? "Edit account" : "Add account"}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        <div className="field">
          <label htmlFor="acc-name">Name</label>
          <input
            id="acc-name"
            autoFocus
            maxLength={60}
            placeholder="e.g. Main bank"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
          />
        </div>
        <div className="field">
          <label htmlFor="acc-type">Type</label>
          <select id="acc-type" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
            {ACCOUNT_TYPES.map((t) => (
              <option key={t} value={t}>
                {ACCOUNT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="acc-opening">{debt ? "Owed at the start" : "Starting balance"}</label>
          <div className="money-input">
            <span aria-hidden="true">{currencySymbol(currency)}</span>
            <input
              id="acc-opening"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={opening}
              onChange={(e) => setOpening(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
            />
          </div>
          <small>
            {debt
              ? "What you owed when you started tracking. Spending on it adds to what's owed."
              : "The balance before the transactions you log here."}
          </small>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          {a && (
            <>
              <button
                type="button"
                className="icon-btn danger-hover"
                onClick={remove}
                aria-label="Delete account"
                title="Delete account"
                disabled={busy}
              >
                <Trash2 />
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => run(() => updateAccount(a.id, { archived: !a.archived }), a.archived ? "Account restored" : "Account archived")}
              >
                {a.archived ? <ArchiveRestore /> : <Archive />} {a.archived ? "Unarchive" : "Archive"}
              </button>
            </>
          )}
          <span className="spacer" />
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            {a ? "Save" : "Add account"}
          </button>
        </div>
      </div>
    </div>
  );
}
