"use client";

import { useRef, useState } from "react";
import { Mic, Trash2, X } from "lucide-react";
import { useAiEnabled } from "@/lib/client/ai";
import { BrainDump } from "@/components/AiReview";
import { useEscape } from "@/lib/client/escape";
import { useToast } from "@/lib/client/toast";
import { ApiClientError } from "@/lib/client/api";
import { createTransaction, updateTransaction, type TxInput } from "@/lib/client/finance";
import { centsToInput, currencySymbol, parseMoney } from "@/lib/client/money";
import { readPref, writePref } from "@/lib/client/prefs";
import { toDateStr } from "@/lib/shared/logic";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type FinanceAccountDTO,
  type TransactionDTO,
  type TxKind,
} from "@/lib/shared/types";
import { useDeleteTx } from "./useDeleteTx";

const LAST_KEY = "fs-fin-last";
interface Last {
  expense?: string;
  income?: string;
  accountId?: string | null;
}

const KIND_LABEL: Record<TxKind, string> = { expense: "Expense", income: "Income", transfer: "Transfer" };

function categoriesFor(kind: TxKind): readonly string[] {
  return kind === "income" ? INCOME_CATEGORIES : kind === "expense" ? EXPENSE_CATEGORIES : [];
}

/**
 * Add or edit one transaction. Common case in two taps: "Add" opens it with the amount focused
 * and the last used category and account preselected; type the amount, press Enter (or Save).
 */
export default function TxSheet({
  tx,
  accounts,
  currency,
  onClose,
}: {
  tx: TransactionDTO | null;
  accounts: FinanceAccountDTO[];
  currency: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const removeTx = useDeleteTx(currency);
  const last = readPref<Last>(LAST_KEY, {});
  const open = accounts.filter((a) => !a.archived || a.id === tx?.accountId || a.id === tx?.toAccountId);
  const known = (id: string | null | undefined) => (id && open.some((a) => a.id === id) ? id : "");

  const [kind, setKind] = useState<TxKind>(tx?.kind ?? "expense");
  const [amount, setAmount] = useState(tx ? centsToInput(tx.amount) : "");
  const [category, setCategory] = useState<Record<TxKind, string>>(() => ({
    expense: tx?.kind === "expense" ? tx.category : last.expense && (EXPENSE_CATEGORIES as readonly string[]).includes(last.expense) ? last.expense : EXPENSE_CATEGORIES[0],
    income: tx?.kind === "income" ? tx.category : last.income && (INCOME_CATEGORIES as readonly string[]).includes(last.income) ? last.income : INCOME_CATEGORIES[0],
    transfer: "",
  }));
  const [accountId, setAccountId] = useState(tx ? known(tx.accountId) : known(last.accountId));
  const [toAccountId, setToAccountId] = useState(known(tx?.toAccountId));
  const [date, setDate] = useState(tx?.date ?? toDateStr());
  const [note, setNote] = useState(tx?.note ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const aiEnabled = useAiEnabled();
  const [sayIt, setSayIt] = useState(false);
  useEscape(onClose);

  const cents = parseMoney(amount);
  const cats = categoriesFor(kind);
  // A category that isn't in the list (old data, the assistant) still shows as a chip.
  const chips = kind !== "transfer" && category[kind] && !cats.includes(category[kind]) ? [...cats, category[kind]] : cats;

  const save = async () => {
    if (savingRef.current) return;
    if (!cents || cents <= 0) return setError("Enter an amount, like 12.50");
    if (kind === "transfer") {
      if (!accountId || !toAccountId) return setError("Pick a From and a To account");
      if (accountId === toAccountId) return setError("Pick two different accounts");
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Pick a date");
    setError("");
    savingRef.current = true;
    setSaving(true);
    const body: TxInput = {
      kind,
      amount: cents,
      category: kind === "transfer" ? "" : category[kind] || "Other",
      note: note.trim().slice(0, 300),
      date,
      accountId: accountId || null,
      toAccountId: kind === "transfer" ? toAccountId || null : null,
    };
    try {
      if (tx) await updateTransaction(tx.id, body);
      else await createTransaction(body);
      if (kind !== "transfer") writePref<Last>(LAST_KEY, { ...last, [kind]: body.category, accountId: body.accountId });
      toast(tx ? "Saved" : `${KIND_LABEL[kind]} added`, "success");
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not save");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const enter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      save();
    }
  };

  return (
    <div className="modal-overlay fin-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal fin-sheet" role="dialog" aria-modal="true" aria-labelledby="tx-title">
        <div className="modal-head">
          <h3 id="tx-title">{tx ? "Edit transaction" : sayIt ? "Say it" : "Add transaction"}</h3>
          <div className="modal-head-actions">
            {!tx && aiEnabled && (
              <button
                type="button"
                className={`btn btn-sm ${sayIt ? "btn-ghost" : "btn-secondary"}`}
                onClick={() => setSayIt((v) => !v)}
                aria-pressed={sayIt}
              >
                {sayIt ? "Type it" : (
                  <>
                    <Mic aria-hidden="true" /> Say it
                  </>
                )}
              </button>
            )}
            <button className="icon-btn" onClick={onClose} aria-label="Close">
              <X />
            </button>
          </div>
        </div>

        {sayIt ? (
          <BrainDump schedule={false} autoListen placeholder="e.g. spent 12 on lunch and 40 on fuel" onDone={onClose} />
        ) : (
          <>

        <div className="segmented fin-kind" role="group" aria-label="Type">
          {(["expense", "income", "transfer"] as const).map((k) => (
            <button key={k} type="button" className={kind === k ? "active" : ""} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>

        <label className="amount-field">
          <span className="amount-symbol" aria-hidden="true">
            {currencySymbol(currency)}
          </span>
          <input
            autoFocus
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            aria-label={`Amount in ${currency}`}
            aria-invalid={!!error && !cents}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setError("");
            }}
            onKeyDown={enter}
          />
        </label>

        {kind !== "transfer" ? (
          <div className="field">
            <label id="tx-cat">Category</label>
            <div className="chip-row" role="radiogroup" aria-labelledby="tx-cat">
              {chips.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={category[kind] === c}
                  className={`chip-btn ${category[kind] === c ? "on" : ""}`}
                  onClick={() => setCategory((all) => ({ ...all, [kind]: c }))}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="field-row">
          {kind === "transfer" ? (
            <>
              <div className="field">
                <label htmlFor="tx-from">From</label>
                <AccountSelect id="tx-from" accounts={open} value={accountId} onChange={setAccountId} placeholder="Pick an account" />
              </div>
              <div className="field">
                <label htmlFor="tx-to">To</label>
                <AccountSelect id="tx-to" accounts={open} value={toAccountId} onChange={setToAccountId} placeholder="Pick an account" />
              </div>
            </>
          ) : (
            <div className="field">
              <label htmlFor="tx-account">Account</label>
              <AccountSelect id="tx-account" accounts={open} value={accountId} onChange={setAccountId} placeholder="No account" />
            </div>
          )}
          <div className="field">
            <label htmlFor="tx-date">Date</label>
            <input id="tx-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>

        <div className="field">
          <label htmlFor="tx-note">Note</label>
          <input
            id="tx-note"
            type="text"
            maxLength={300}
            placeholder="Optional"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={enter}
          />
        </div>

        {kind === "transfer" && open.length < 2 && <p className="muted small">A transfer moves money between two of your accounts. Add accounts first.</p>}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="modal-actions">
          {tx && (
            <button
              type="button"
              className="btn btn-ghost danger-text"
              onClick={() => {
                onClose();
                removeTx(tx);
              }}
            >
              <Trash2 /> Delete
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
            {tx ? "Save" : `Add ${KIND_LABEL[kind].toLowerCase()}`}
          </button>
        </div>
          </>
        )}
      </div>
    </div>
  );
}

function AccountSelect({
  id,
  accounts,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  accounts: FinanceAccountDTO[];
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {accounts.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name}
        </option>
      ))}
    </select>
  );
}
