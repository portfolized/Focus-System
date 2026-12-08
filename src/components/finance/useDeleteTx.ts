"use client";

import { useCallback } from "react";
import { useToast } from "@/lib/client/toast";
import { ApiClientError } from "@/lib/client/api";
import { createTransaction, deleteTransaction } from "@/lib/client/finance";
import { formatMoney } from "@/lib/client/money";
import type { TransactionDTO } from "@/lib/shared/types";

/**
 * Deletes a transaction with a 5 s "Undo" toast, like tasks. The delete is sent at once (so every
 * number updates right away); Undo adds the same transaction back.
 */
export function useDeleteTx(currency: string) {
  const toast = useToast();
  return useCallback(
    async (tx: TransactionDTO) => {
      try {
        await deleteTransaction(tx.id);
      } catch (err) {
        toast(err instanceof ApiClientError ? err.message : "Could not delete", "error");
        return;
      }
      const what = tx.note || tx.category || "transaction";
      toast(`Deleted ${formatMoney(tx.amount, currency)} · ${what.length > 24 ? what.slice(0, 23) + "…" : what}`, "info", {
        action: {
          label: "Undo",
          run: () => {
            createTransaction({
              kind: tx.kind,
              amount: tx.amount,
              category: tx.category,
              note: tx.note,
              date: tx.date,
              accountId: tx.accountId,
              toAccountId: tx.toAccountId,
            }).catch((err) => toast(err instanceof ApiClientError ? err.message : "Could not undo", "error"));
          },
        },
      });
    },
    [toast, currency],
  );
}
