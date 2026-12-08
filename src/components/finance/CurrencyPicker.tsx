"use client";

import { useState } from "react";
import { useStore } from "@/lib/client/store";
import { useToast } from "@/lib/client/toast";
import { invalidateFinance } from "@/lib/client/finance";
import { currencyName, currencyOptions, localeCurrency } from "@/lib/client/money";
import { writePref } from "@/lib/client/prefs";
import { useMounted } from "@/lib/client/clock";

/** Set once the user picked a currency on this device (the server default is "USD"). */
export const CURRENCY_CHOSEN = "fs-currency-chosen";

export function CurrencySelect({
  id,
  value,
  onChange,
  disabled,
}: {
  id?: string;
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
}) {
  // Currency names follow the browser's language: render them after hydration only.
  const mounted = useMounted();
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      {currencyOptions(value).map((c) => (
        <option key={c} value={c}>
          {mounted ? `${c} · ${currencyName(c)}` : c}
        </option>
      ))}
    </select>
  );
}

/** Saves the currency on the account (shared with the app) and remembers the choice. */
export function useSetCurrency() {
  const { updateSettings } = useStore();
  const toast = useToast();
  return async (code: string) => {
    const ok = await updateSettings({ currency: code });
    if (ok) {
      writePref(CURRENCY_CHOSEN, true);
      invalidateFinance();
      toast(`Currency set to ${code}`, "success");
    }
    return ok;
  };
}

/** First use of Finance: pick the currency, with the browser's locale preselected. */
export function CurrencyChoice() {
  const [code, setCode] = useState(() => localeCurrency());
  const [busy, setBusy] = useState(false);
  const setCurrency = useSetCurrency();
  return (
    <div className="currency-choice">
      <label htmlFor="first-currency">Your currency</label>
      <div className="input-row">
        <CurrencySelect id="first-currency" value={code} onChange={setCode} disabled={busy} />
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await setCurrency(code);
            setBusy(false);
          }}
        >
          Use {code}
        </button>
      </div>
    </div>
  );
}
