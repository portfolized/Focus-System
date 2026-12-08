"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Plus, Search, Trash2 } from "lucide-react";
import { EmptyLine } from "@/components/Viz";
import { searchTransactions, useFinanceVersion } from "@/lib/client/finance";
import { formatMoney } from "@/lib/client/money";
import { shiftDate } from "@/lib/shared/logic";
import type { FinanceAccountDTO, TransactionDTO, TxKind } from "@/lib/shared/types";
import { useDeleteTx } from "./useDeleteTx";

const FILTERS: { value: TxKind | ""; label: string }[] = [
  { value: "", label: "All" },
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "transfer", label: "Transfer" },
];

const PAGE = 60;

/** "Transactions": the month's list grouped by day; searching looks through every month. */
export default function Transactions({
  monthTx,
  accounts,
  currency,
  today,
  onEdit,
  onAdd,
}: {
  onAdd?: () => void;
  monthTx: TransactionDTO[];
  accounts: FinanceAccountDTO[];
  currency: string;
  today: string;
  onEdit: (tx: TransactionDTO) => void;
}) {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<TxKind | "">("");
  const [limit, setLimit] = useState(PAGE);
  const [found, setFound] = useState<{ key: string; list: TransactionDTO[] } | null>(null);
  const [searchError, setSearchError] = useState("");
  const version = useFinanceVersion();
  const removeTx = useDeleteTx(currency);
  const query = q.trim();
  const key = `${query}|${kind}|${version}`;

  useEffect(() => {
    if (!query) return;
    let alive = true;
    const t = setTimeout(() => {
      searchTransactions({ q: query, kind, limit: 200 })
        .then((list) => {
          if (!alive) return;
          setFound({ key, list });
          setSearchError("");
        })
        .catch((e) => alive && setSearchError(e instanceof Error ? e.message : "Search failed"));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query, kind, key]);

  const searching = !!query;
  const results = searching ? (found?.key === key ? found.list : null) : monthTx.filter((t) => !kind || t.kind === kind);
  const shown = (results ?? []).slice(0, limit);
  const names = new Map(accounts.map((a) => [a.id, a.name]));

  const groups: { date: string; list: TransactionDTO[] }[] = [];
  for (const t of shown) {
    const g = groups[groups.length - 1];
    if (g && g.date === t.date) g.list.push(t);
    else groups.push({ date: t.date, list: [t] });
  }

  const dayLabel = (ds: string) => {
    if (ds === today) return "Today";
    if (ds === shiftDate(today, -1)) return "Yesterday";
    return new Date(ds + "T00:00:00").toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: ds.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
    });
  };

  return (
    <div className="tx">
      <div className="tx-tools">
        <label className="search tx-search">
          <Search aria-hidden="true" />
          <input
            type="search"
            placeholder="Search all months"
            aria-label="Search transactions in all months"
            value={q}
            maxLength={100}
            onChange={(e) => {
              setQ(e.target.value);
              setLimit(PAGE);
            }}
          />
        </label>
        <div className="segmented segmented-sm" role="group" aria-label="Show">
          {FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              className={kind === f.value ? "active" : ""}
              aria-pressed={kind === f.value}
              onClick={() => {
                setKind(f.value);
                setLimit(PAGE);
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {searching && searchError && <p className="form-error">{searchError}</p>}
      {searching && !results && !searchError && <p className="muted small">Searching…</p>}
      {results && results.length === 0 && (
        <EmptyLine
          icon={searching ? <Search /> : <ArrowLeftRight />}
          action={
            !searching && onAdd ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onAdd}>
                <Plus aria-hidden="true" /> Add transaction
              </button>
            ) : undefined
          }
        >
          {searching ? `Nothing matches "${query}".` : kind ? "Nothing of this type this month." : "No transactions this month."}
        </EmptyLine>
      )}
      {searching && results && results.length > 0 && (
        <p className="muted small">
          {results.length >= 200 ? "200+" : results.length} result{results.length === 1 ? "" : "s"} in all months
        </p>
      )}

      {groups.map((g) => {
        const net = g.list.reduce((s, t) => s + (t.kind === "income" ? t.amount : t.kind === "expense" ? -t.amount : 0), 0);
        return (
          <section key={g.date} className="tx-day" aria-label={dayLabel(g.date)}>
            <div className="tx-day-head">
              <span>{dayLabel(g.date)}</span>
              {net !== 0 && <span>{net > 0 ? `+${formatMoney(net, currency)}` : formatMoney(net, currency)}</span>}
            </div>
            <ul className="rows tx-rows">
              {g.list.map((t) => {
                const title =
                  t.note ||
                  (t.kind === "transfer" ? "Transfer" : t.category || "Other");
                const meta =
                  t.kind === "transfer"
                    ? `${names.get(t.accountId ?? "") ?? "?"} → ${names.get(t.toAccountId ?? "") ?? "?"}`
                    : [t.note ? t.category : "", t.accountId ? names.get(t.accountId) : ""].filter(Boolean).join(" · ");
                return (
                  <li key={t.id}>
                    <button type="button" className="tx-row" onClick={() => onEdit(t)} aria-label={`Edit ${title}, ${formatMoney(t.amount, currency)}`}>
                      <span className="tx-main">
                        <span className="tx-title">{title}</span>
                        {meta && <span className="tx-meta">{meta}</span>}
                      </span>
                      <span className={`tx-amount ${t.kind}`}>
                        {t.kind === "income" ? "+" : t.kind === "expense" ? "−" : ""}
                        {formatMoney(t.amount, currency)}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm danger-hover tx-delete"
                      onClick={() => removeTx(t)}
                      aria-label={`Delete ${title}`}
                      title="Delete"
                    >
                      <Trash2 />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {results && results.length > limit && (
        <button type="button" className="text-btn" onClick={() => setLimit((l) => l + PAGE)}>
          Show more
        </button>
      )}
    </div>
  );
}
