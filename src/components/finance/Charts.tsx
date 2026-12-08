"use client";

import { useId, useState } from "react";
import { formatDelta, formatMoney, formatMoneyCompact, formatPct } from "@/lib/client/money";
import { monthLabel } from "@/lib/client/finance";
import type { FinanceCategoryStat, FinanceMonthStat } from "@/lib/shared/types";

/** Budget state: amber from 85 %, red over 100 %. */
export function budgetState(spent: number, limit: number) {
  if (limit <= 0) return "";
  const r = spent / limit;
  return r > 1 ? "over" : r > 0.85 ? "warn" : "";
}

/** Shades of the money colour for the category donut (largest first); the rest share the last. */
const SHADES = [1, 0.78, 0.6, 0.46, 0.34, 0.24, 0.16];
const shade = (i: number) => SHADES[Math.min(i, SHADES.length - 1)];

/**
 * "Spending by category": a donut of where the money went and, next to it, one row per category
 * with the change vs last month and, with a budget, how much of it is used.
 */
export function CategoryBars({ rows, currency }: { rows: FinanceCategoryStat[]; currency: string }) {
  const [all, setAll] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(1, ...rows.map((r) => r.amount));
  const shown = all ? rows : rows.slice(0, 8);
  const total = rows.reduce((s, r) => s + Math.max(0, r.amount), 0);
  const act = rows.find((r) => r.category === active);

  // Donut: the six biggest, then "Other".
  const positive = rows.filter((r) => r.amount > 0);
  const top = positive.slice(0, 6);
  const other = positive.slice(6).reduce((s, r) => s + r.amount, 0);
  const segs = [...top.map((r) => ({ key: r.category, amount: r.amount })), ...(other > 0 ? [{ key: "Other", amount: other }] : [])];
  const R = 40;
  const C = 2 * Math.PI * R;
  const gap = segs.length > 1 ? 1.4 : 0;
  let offset = 0;

  return (
    <div className="cat-wrap" onMouseLeave={() => setActive(null)}>
      {total > 0 && (
        <div className="donut" role="img" aria-label={`Spent ${formatMoney(total, currency)}, most on ${segs[0]?.key ?? ""}`}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle className="donut-track" cx="50" cy="50" r={R} />
            {segs.map((sg, i) => {
              const len = (sg.amount / total) * C;
              const el = (
                <circle
                  key={sg.key}
                  className={`donut-seg ${active && active !== sg.key && !(sg.key === "Other" && !top.some((t) => t.category === active)) ? "dim" : ""}`}
                  cx="50"
                  cy="50"
                  r={R}
                  style={{ strokeOpacity: shade(i) }}
                  strokeDasharray={`${Math.max(0.01, len - gap)} ${C}`}
                  strokeDashoffset={-offset}
                  onMouseEnter={() => setActive(sg.key === "Other" ? null : sg.key)}
                />
              );
              offset += len;
              return el;
            })}
          </svg>
          <div className="donut-centre">
            <span>{act ? act.category : "Spent"}</span>
            <strong>{formatMoneyCompact(act ? act.amount : total, currency)}</strong>
            {act && total > 0 && <span>{formatPct(act.amount / total)}</span>}
          </div>
        </div>
      )}
      <div className="cat-side">
        <ul className="cat-list">
          {shown.map((r) => {
            const delta = r.amount > 0 ? formatDelta(r.amount, r.prevAmount) : null;
            const hasBudget = r.budget != null && r.budget > 0;
            const pct = hasBudget ? Math.min(100, (r.amount / r.budget!) * 100) : (r.amount / max) * 100;
            const state = hasBudget ? budgetState(r.amount, r.budget!) : "";
            const idx = positive.indexOf(r);
            return (
              <li
                key={r.category}
                className={`cat-row ${active === r.category ? "active" : ""}`}
                onMouseEnter={() => setActive(r.category)}
              >
                <div className="cat-line">
                  <i
                    className="cat-dot"
                    aria-hidden="true"
                    style={{ opacity: idx < 0 ? 0.16 : shade(Math.min(idx, 6)) }}
                  />
                  <span className="cat-name">{r.category}</span>
                  {delta && delta !== "0%" && (
                    <span
                      className={`delta-pill ${delta.startsWith("−") ? "good" : "bad"}`}
                      title={`Last month ${formatMoney(r.prevAmount, currency)}`}
                    >
                      {delta}
                    </span>
                  )}
                  <strong className="cat-amount">{formatMoney(r.amount, currency)}</strong>
                </div>
                <div
                  className={`cat-bar ${hasBudget ? "budget" : ""} ${state}`}
                  role={hasBudget ? "progressbar" : undefined}
                  aria-label={hasBudget ? `${r.category} budget used` : undefined}
                  aria-valuenow={hasBudget ? Math.round((r.amount / r.budget!) * 100) : undefined}
                  aria-valuemin={hasBudget ? 0 : undefined}
                  aria-valuemax={hasBudget ? 100 : undefined}
                >
                  <i style={{ width: `${Math.max(r.amount > 0 ? 1.5 : 0, pct)}%` }} />
                </div>
                {hasBudget && (
                  <span className={`cat-budget ${state}`}>
                    of {formatMoney(r.budget!, currency)} · {formatPct(r.amount / r.budget!)}
                    {state === "over" ? ` · ${formatMoney(r.amount - r.budget!, currency)} over` : ""}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {rows.length > 8 && (
          <button type="button" className="text-btn" onClick={() => setAll((v) => !v)} aria-expanded={all}>
            {all ? "Show less" : `Show all ${rows.length}`}
          </button>
        )}
      </div>
    </div>
  );
}

/** A smooth line through the points (Catmull-Rom as cubic Béziers), kept inside 0..h. */
function smoothPath(pts: [number, number][], h: number) {
  if (!pts.length) return "";
  const clamp = (y: number) => Math.min(h, Math.max(0, y));
  let d = `M${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = clamp(p1[1] + (p2[1] - p0[1]) / 6);
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = clamp(p2[1] - (p3[1] - p1[1]) / 6);
    d += ` C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`;
  }
  return d;
}

/**
 * "12-month trend": income and spent as two smooth lines with a soft fill. Hover or focus a month
 * for its numbers; click to open it.
 */
export function TrendChart({
  trend,
  month,
  currency,
  onPick,
}: {
  trend: FinanceMonthStat[];
  month: string;
  currency: string;
  onPick: (month: string) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const max = Math.max(1, ...trend.map((t) => Math.max(t.income, t.expense))) * 1.12;
  const focus = trend.find((t) => t.month === (hover ?? month)) ?? trend[trend.length - 1];
  const W = 300;
  const H = 120;
  const n = trend.length || 1;
  const x = (i: number) => ((i + 0.5) / n) * W;
  const y = (v: number) => H - (v / max) * H;
  const line = (key: "income" | "expense") => smoothPath(trend.map((t, i) => [x(i), y(t[key])]), H);
  const area = (key: "income" | "expense") =>
    trend.length ? `${line(key)} L${x(trend.length - 1).toFixed(2)},${H} L${x(0).toFixed(2)},${H} Z` : "";
  const fi = focus ? trend.indexOf(focus) : -1;
  const pct = (v: number) => `${(v / max) * 100}%`;

  return (
    <div className="trend">
      <div className="trend-plot">
        <svg className="trend-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={`in${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className="stop-in" stopOpacity="0.28" />
              <stop offset="1" className="stop-in" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`out${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className="stop-out" stopOpacity="0.24" />
              <stop offset="1" className="stop-out" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((g) => (
            <line key={g} className="grid" x1="0" x2={W} y1={H * g} y2={H * g} vectorEffect="non-scaling-stroke" />
          ))}
          <path d={area("income")} fill={`url(#in${uid})`} />
          <path d={area("expense")} fill={`url(#out${uid})`} />
          <path className="line in" d={line("income")} vectorEffect="non-scaling-stroke" />
          <path className="line out" d={line("expense")} vectorEffect="non-scaling-stroke" />
        </svg>
        {focus && fi >= 0 && (
          <div className="trend-guide" style={{ left: `${((fi + 0.5) / n) * 100}%` }} aria-hidden="true">
            <i className="dot in" style={{ bottom: pct(focus.income) }} />
            <i className="dot out" style={{ bottom: pct(focus.expense) }} />
          </div>
        )}
        <span className="trend-max" aria-hidden="true">
          {formatMoneyCompact(max / 1.12, currency)}
        </span>
        <div className="trend-hit" onMouseLeave={() => setHover(null)}>
          {trend.map((t) => (
            <button
              key={t.month}
              type="button"
              className={t.month === month ? "current" : ""}
              onMouseEnter={() => setHover(t.month)}
              onFocus={() => setHover(t.month)}
              onBlur={() => setHover(null)}
              onClick={() => onPick(t.month)}
              aria-label={`${monthLabel(t.month)}: income ${formatMoney(t.income, currency)}, spent ${formatMoney(t.expense, currency)}`}
              aria-pressed={t.month === month}
            />
          ))}
        </div>
      </div>
      <div className="trend-labels" aria-hidden="true">
        {trend.map((t) => {
          const [, m] = t.month.split("-").map(Number);
          return (
            <span key={t.month} className={`${t.month === month ? "current" : ""} ${t.month === focus?.month ? "focus" : ""}`}>
              {new Date(2000, m - 1, 1).toLocaleDateString(undefined, { month: "narrow" })}
            </span>
          );
        })}
      </div>
      {focus && (
        <p className="chart-caption" aria-live="polite">
          <strong>{monthLabel(focus.month)}</strong>
          <span>
            <i className="dot in" aria-hidden="true" /> Income {formatMoneyCompact(focus.income, currency)}
          </span>
          <span>
            <i className="dot out" aria-hidden="true" /> Spent {formatMoneyCompact(focus.expense, currency)}
          </span>
          <span className={focus.net < 0 ? "neg" : ""}>Saved {formatMoneyCompact(focus.net, currency)}</span>
        </p>
      )}
    </div>
  );
}

/** "Daily spending": one small bar per day of the month, with the daily average as a dashed line. */
export function DailyChart({
  daily,
  average,
  today,
  currency,
}: {
  daily: { date: string; expense: number }[];
  average: number;
  today: string;
  currency: string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, average, ...daily.map((d) => d.expense));
  const total = daily.reduce((s, d) => s + d.expense, 0);
  const day = daily.find((d) => d.date === hover);
  const fmtDay = (ds: string) =>
    new Date(ds + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const busiest = daily.reduce((b, d) => (d.expense > (b?.expense ?? 0) ? d : b), null as (typeof daily)[number] | null);

  return (
    <div className="daily">
      <div
        className="daily-bars"
        role="img"
        aria-label={`Daily spending: ${formatMoney(total, currency)} this month${busiest ? `, most on ${fmtDay(busiest.date)} (${formatMoney(busiest.expense, currency)})` : ""}`}
        onMouseLeave={() => setHover(null)}
      >
        {average > 0 && <span className="daily-avg" style={{ bottom: `${(average / max) * 100}%` }} aria-hidden="true" />}
        {daily.map((d) => (
          <span
            key={d.date}
            className={`daily-col ${d.date > today ? "future" : ""} ${d.date === today ? "today" : ""} ${d.date === hover ? "hover" : ""}`}
            onMouseEnter={() => setHover(d.date)}
            title={`${fmtDay(d.date)} · ${formatMoney(d.expense, currency)}`}
          >
            <i style={{ height: d.expense > 0 ? `${Math.max(3, (d.expense / max) * 100)}%` : 0 }} />
          </span>
        ))}
      </div>
      <div className="daily-axis" aria-hidden="true">
        {daily.map((d, i) => (
          <span key={d.date}>{i === 0 || (i + 1) % 7 === 1 || i === daily.length - 1 ? Number(d.date.slice(8)) : ""}</span>
        ))}
      </div>
      <p className="chart-caption" aria-live="polite">
        {day ? (
          <>
            <strong>{fmtDay(day.date)}</strong>
            <span>{formatMoney(day.expense, currency)} spent</span>
          </>
        ) : (
          <>
            <span>
              <i className="dash" aria-hidden="true" /> Daily average {formatMoney(average, currency)}
            </span>
            {busiest && busiest.expense > 0 && (
              <span>
                Most on {fmtDay(busiest.date)} · {formatMoney(busiest.expense, currency)}
              </span>
            )}
          </>
        )}
      </p>
    </div>
  );
}
