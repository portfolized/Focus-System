"use client";

import { useState } from "react";
import { ChartPie, Plus, TrendingUp } from "lucide-react";
import { BigMoney, EmptyLine, useCountUp } from "@/components/Viz";
import { INVESTMENT_TYPE_LABELS } from "@/lib/client/finance";
import { formatMoney, formatPct } from "@/lib/client/money";
import { fmtDateShort } from "@/lib/shared/logic";
import type { InvestmentDTO, PortfolioDTO } from "@/lib/shared/types";
import { INVESTMENT_ICON_MAP } from "./planIcons";

/** "+12.3%" / "−4.0%" */
function ratePct(rate: number) {
  const pct = Math.abs(rate * 100);
  return `${rate >= 0 ? "+" : "−"}${pct >= 100 ? Math.round(pct) : pct.toFixed(1)}%`;
}

/** Investments: what they're worth, what was paid in, the gain, the split by type and each holding. */
export default function InvestmentsTab({
  portfolio: p,
  currency,
  onEdit,
}: {
  portfolio: PortfolioDTO;
  currency: string;
  onEdit: (h: InvestmentDTO | null) => void;
}) {
  const money = (c: number) => formatMoney(c, currency);
  const [showSold, setShowSold] = useState(false);
  const held = p.holdings.filter((h) => !h.sold);
  const sold = p.holdings.filter((h) => h.sold);
  const value = useCountUp(p.value);
  const up = p.gain >= 0;

  if (!p.holdings.length) {
    return (
      <section className="fin-empty" aria-labelledby="inv-empty-title">
        <span className="fin-empty-icon" aria-hidden="true">
          <TrendingUp />
        </span>
        <h2 id="inv-empty-title">Track your investments</h2>
        <p>Add your stocks, funds, gold, crypto, deposits or property. See what you paid, what it&apos;s worth and how much you&apos;ve gained.</p>
        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={() => onEdit(null)}>
            <Plus aria-hidden="true" /> Add investment
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="hero fin-hero" aria-labelledby="inv-label">
        <span className="fin-hero-label" id="inv-label">
          <TrendingUp aria-hidden="true" /> Investments
        </span>
        <strong className="fin-hero-value" aria-label={money(p.value)}>
          <BigMoney text={money(value)} />
        </strong>
        <span className="fin-hero-sub">
          <span>
            Paid in <b>{money(p.invested)}</b>
          </span>
          <span>
            {up ? "Gain" : "Loss"} <b className={up ? "gain" : "loss"}>{money(Math.abs(p.gain))}</b>
            {p.returnRate != null && <span className={`delta-pill ${up ? "good" : "bad"}`}>{ratePct(p.returnRate)}</span>}
          </span>
        </span>
      </section>

      {p.byType.length > 0 && (
        <section className="block" aria-labelledby="inv-type-title">
          <h2 className="section-title" id="inv-type-title">
            <ChartPie aria-hidden="true" /> By type
          </h2>
          <ul className="cat-list inv-types">
            {p.byType.map((t) => (
              <li key={t.type} className="cat-row">
                <div className="cat-line">
                  <span className="cat-name">
                    {INVESTMENT_TYPE_LABELS[t.type]} <small>{formatPct(t.share)}</small>
                  </span>
                  <strong className="cat-amount">{money(t.value)}</strong>
                </div>
                <div className="cat-bar budget money">
                  <i style={{ width: `${Math.max(t.value > 0 ? 1.5 : 0, t.share * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="block" aria-labelledby="inv-list-title">
        <div className="block-head">
          <h2 className="section-title" id="inv-list-title">
            <TrendingUp aria-hidden="true" /> Holdings <span className="count">{held.length}</span>
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEdit(null)}>
            <Plus aria-hidden="true" /> Add investment
          </button>
        </div>
        {held.length === 0 ? (
          <EmptyLine icon={<TrendingUp />}>Nothing held right now.</EmptyLine>
        ) : (
          <HoldingRows rows={held} money={money} onEdit={onEdit} />
        )}
        {sold.length > 0 && (
          <>
            <button type="button" className="text-btn" onClick={() => setShowSold((v) => !v)} aria-expanded={showSold}>
              {showSold ? "Hide sold" : `Show sold (${sold.length})`}
            </button>
            {showSold && <HoldingRows rows={sold} money={money} onEdit={onEdit} muted />}
          </>
        )}
      </section>
    </>
  );
}

function HoldingRows({
  rows,
  money,
  onEdit,
  muted = false,
}: {
  rows: InvestmentDTO[];
  money: (c: number) => string;
  onEdit: (h: InvestmentDTO) => void;
  muted?: boolean;
}) {
  return (
    <ul className={`rows fin-rows ${muted ? "archived" : ""}`}>
      {rows.map((h) => {
        const Icon = INVESTMENT_ICON_MAP[h.type];
        const up = h.gain >= 0;
        const meta = [INVESTMENT_TYPE_LABELS[h.type]];
        if (h.symbol) meta.push(h.symbol);
        if (h.quantity != null) meta.push(`${h.quantity} units`);
        meta.push(h.sold ? "sold" : `updated ${fmtDateShort(h.valueDate)}`);
        return (
          <li key={h.id}>
            <button
              type="button"
              className="fin-row"
              onClick={() => onEdit(h)}
              aria-label={`${h.name}: worth ${money(h.value)}, ${up ? "gain" : "loss"} ${money(Math.abs(h.gain))}. Edit`}
            >
              <span className="acc-icon" aria-hidden="true">
                <Icon />
              </span>
              <span className="row-title">
                {h.name}
                <span className="row-meta">{meta.join(" · ")}</span>
              </span>
              <span className="fin-row-amount">
                {money(h.value)}
                <span className={`row-meta ${h.gain === 0 ? "" : up ? "gain" : "loss"}`}>
                  {h.gain === 0 ? `paid ${money(h.invested)}` : `${up ? "+" : "−"}${money(Math.abs(h.gain))}${h.returnRate != null ? ` · ${ratePct(h.returnRate)}` : ""}`}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
