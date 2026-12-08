"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api, ApiClientError } from "@/lib/client/api";
import { useAiEnabled } from "@/lib/client/ai";
import { openChat } from "@/lib/client/chat";
import { usePref, writePref } from "@/lib/client/prefs";
import { useStore } from "@/lib/client/store";
import type { AiInsight } from "@/lib/shared/types";

const KEY = "fs-ai-insights";
const AREA_LABEL: Record<AiInsight["area"], string> = { focus: "Focus", tasks: "Tasks", money: "Money" };

interface Cached {
  date: string;
  insights: AiInsight[];
}

// One request per day and page load, shared by every mount.
let inflight: Promise<void> | null = null;

/** Dashboard "Insights": a few AI observations about focus, tasks and money, cached for the day. */
export default function Insights() {
  const enabled = useAiEnabled();
  const { today } = useStore();
  const [cached] = usePref<Cached | null>(KEY, null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const fresh = cached?.date === today ? cached.insights : null;

  const load = () => {
    if (inflight) return;
    setLoading(true);
    setError("");
    inflight = api<{ insights: AiInsight[] }>("/api/ai/insights")
      .then((r) => {
        const list = (r.insights ?? []).filter((i) => i && typeof i.title === "string" && typeof i.detail === "string");
        writePref<Cached>(KEY, { date: today, insights: list.slice(0, 6) });
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Couldn't get insights"))
      .finally(() => {
        inflight = null;
        setLoading(false);
      });
  };

  useEffect(() => {
    if (!enabled || fresh || error) return;
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, today, !!fresh]);

  if (!enabled) return null;
  const list = fresh ?? (loading ? null : cached?.insights ?? null);

  return (
    <section className="block insights" aria-labelledby="insights-title" aria-busy={loading}>
      <div className="block-head">
        <h2 className="section-title" id="insights-title">
          Insights
        </h2>
        <button
          type="button"
          className={`icon-btn icon-btn-sm ${loading ? "spinning" : ""}`}
          onClick={load}
          disabled={loading}
          aria-label="Refresh insights"
          title="Refresh"
        >
          <RefreshCw />
        </button>
      </div>
      {error && <p className="muted small">{error}</p>}
      {!list && !error && (
        <div className="insight-skeleton" aria-hidden="true">
          <span className="sk" />
          <span className="sk" />
        </div>
      )}
      {list && list.length === 0 && !error && <p className="muted small">Nothing stands out yet. Check back after a few sessions.</p>}
      {list && list.length > 0 && (
        <ul className="insight-list">
          {list.map((i, n) => (
            <li key={n}>
              <span className="insight-area">{AREA_LABEL[i.area] ?? i.area}</span>
              <strong>{i.title}</strong>
              <p>{i.detail}</p>
              <button type="button" className="text-link insight-ask" onClick={() => openChat(`Tell me more about: ${i.title}`)}>
                Ask AI
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
