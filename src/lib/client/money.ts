/**
 * Money helpers for the finance tracker. The API stores every amount as an integer number of
 * minor units ("cents", 1/100 of the currency) of the user's currency, so the client always
 * converts with a factor of 100 (the backend's CSV export and AI facts do the same).
 */

const MAX_CENTS = 1e13;

type Fmt = { format: (n: number) => string };
const formatters = new Map<string, Fmt>();

function formatter(currency: string, kind: "full" | "whole" | "compact"): Fmt {
  const key = `${currency}|${kind}`;
  let f: Fmt | undefined = formatters.get(key);
  if (!f) {
    const opts: Intl.NumberFormatOptions = { style: "currency", currency };
    if (kind === "whole") opts.maximumFractionDigits = 0;
    if (kind === "compact") {
      opts.notation = "compact";
      opts.maximumFractionDigits = 1;
    }
    try {
      f = new Intl.NumberFormat(undefined, opts);
    } catch {
      // Unknown currency code: plain number with the code after it.
      const plain = new Intl.NumberFormat(undefined, {
        minimumFractionDigits: kind === "full" ? 2 : 0,
        maximumFractionDigits: kind === "full" ? 2 : 1,
        notation: kind === "compact" ? "compact" : "standard",
      });
      f = { format: (n: number) => `${plain.format(n)} ${currency}` };
    }
    formatters.set(key, f);
  }
  return f;
}

/** 123456 → "$1,234.56" (in the browser's locale). */
export function formatMoney(cents: number, currency: string) {
  return fixMinus(formatter(currency, "full").format(cents / 100));
}

/**
 * Short form for number tiles: full below 1,000, no decimals below 10,000, then compact
 * ("$12.3K", "$1.2M").
 */
export function formatMoneyCompact(cents: number, currency: string) {
  const major = Math.abs(cents) / 100;
  if (major < 1000) return formatMoney(cents, currency);
  if (major < 10000) return fixMinus(formatter(currency, "whole").format(cents / 100));
  return fixMinus(formatter(currency, "compact").format(cents / 100));
}

/** Typographic minus so negative amounts line up with "+" deltas. */
function fixMinus(s: string) {
  return s.replace(/^-/, "−").replace(/(\s)-/, "$1−");
}

/** The currency symbol on its own ("$", "€", "CHF"), for the amount input. */
export function currencySymbol(currency: string) {
  try {
    const part = new Intl.NumberFormat(undefined, { style: "currency", currency })
      .formatToParts(0)
      .find((p) => p.type === "currency");
    return part?.value ?? currency;
  } catch {
    return currency;
  }
}

/**
 * Parses what a person types into cents: "12.5", "12,50", "1,234.56", "1.234,56", "1 234,50",
 * "$12". Returns null when it isn't a number. Negative values only with allowNegative.
 */
export function parseMoney(input: string, opts: { allowNegative?: boolean } = {}): number | null {
  let s = String(input ?? "")
    .trim()
    .replace(/[\s  ']/g, "")
    .replace(/[−–]/g, "-");
  let negative = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    negative = true;
    s = s.slice(1, -1);
  }
  // Drop currency symbols / codes around the number.
  s = s.replace(/^[^\d.,-]+/, "").replace(/[^\d.,]+$/, "");
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1).replace(/^[^\d.,]+/, "");
  }
  if (!s || !/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let intPart: string;
  let fracPart = "";
  if (lastDot >= 0 && lastComma >= 0) {
    // Both present: the one that comes last is the decimal separator.
    const dec = lastDot > lastComma ? "." : ",";
    const i = s.lastIndexOf(dec);
    intPart = s.slice(0, i).replace(/[.,]/g, "");
    fracPart = s.slice(i + 1);
    if (/[.,]/.test(fracPart)) return null;
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? "." : ",";
    const pieces = s.split(sep);
    const tail = pieces[pieces.length - 1];
    if (pieces.length > 2 || (tail.length === 3 && pieces[0].length > 0 && pieces[0] !== "0")) {
      // "1,234" / "1.234.567": grouping separators, not decimals.
      if (pieces.slice(1).some((p) => p.length !== 3)) return null;
      intPart = pieces.join("");
    } else {
      intPart = pieces[0];
      fracPart = tail;
    }
  } else {
    intPart = s;
  }
  if (!/^\d*$/.test(intPart) || !/^\d*$/.test(fracPart)) return null;
  if (!intPart && !fracPart) return null;

  const frac = (fracPart + "00").slice(0, 2);
  const roundUp = fracPart.length > 2 && Number(fracPart[2]) >= 5 ? 1 : 0;
  const cents = Number(intPart || "0") * 100 + Number(frac) + roundUp;
  if (!Number.isFinite(cents) || cents > MAX_CENTS) return null;
  if (negative && !opts.allowNegative) return null;
  return negative ? -cents : cents;
}

/** Cents → the text to put back into an input ("12.50"; no grouping, dot decimals). */
export function centsToInput(cents: number) {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const frac = abs % 100;
  return `${sign}${Math.floor(abs / 100)}${frac ? `.${String(frac).padStart(2, "0")}` : ""}`;
}

/** 0.4231 → "42%". */
export function formatPct(ratio: number) {
  return `${Math.round(ratio * 100)}%`;
}

/** Change between two amounts as "+12%" / "−8%"; null when there is nothing to compare with. */
export function formatDelta(current: number, previous: number) {
  if (!previous) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return "0%";
  return pct > 0 ? `+${pct}%` : `−${Math.abs(pct)}%`;
}

// ---------------------------------------------------------------- currencies

/** Codes offered in the pickers (the user's current code is added when it's not here). */
export const COMMON_CURRENCIES = [
  "USD", "EUR", "GBP", "INR", "CAD", "AUD", "NZD", "JPY", "CNY", "CHF", "SEK", "NOK", "DKK", "PLN",
  "BRL", "MXN", "ZAR", "NGN", "KES", "EGP", "AED", "SAR", "TRY", "PKR", "BDT", "SGD", "HKD", "KRW",
  "IDR", "PHP", "THB", "MYR", "VND",
] as const;

const EURO_REGIONS = new Set([
  "AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES",
]);
const REGION_CURRENCY: Record<string, string> = {
  US: "USD", GB: "GBP", IN: "INR", CA: "CAD", AU: "AUD", NZ: "NZD", JP: "JPY", CN: "CNY", CH: "CHF", SE: "SEK",
  NO: "NOK", DK: "DKK", PL: "PLN", BR: "BRL", MX: "MXN", ZA: "ZAR", NG: "NGN", KE: "KES", EG: "EGP", AE: "AED",
  SA: "SAR", TR: "TRY", PK: "PKR", BD: "BDT", SG: "SGD", HK: "HKD", KR: "KRW", ID: "IDR", PH: "PHP", TH: "THB",
  MY: "MYR", VN: "VND",
};

/** Best guess of the user's currency from the browser language ("de-DE" → EUR). */
export function localeCurrency(): string {
  try {
    const lang = typeof navigator !== "undefined" ? navigator.language : "en-US";
    const region = new Intl.Locale(lang).maximize().region ?? "US";
    if (EURO_REGIONS.has(region)) return "EUR";
    return REGION_CURRENCY[region] ?? "USD";
  } catch {
    return "USD";
  }
}

/** "EUR" → "Euro" (falls back to the code). */
export function currencyName(code: string) {
  try {
    return new Intl.DisplayNames(undefined, { type: "currency" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function currencyOptions(current?: string) {
  const list: string[] = [...COMMON_CURRENCIES];
  if (current && !list.includes(current)) list.unshift(current);
  return list;
}
