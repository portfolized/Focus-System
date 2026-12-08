"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { api, ApiClientError } from "@/lib/client/api";
import { useAiEnabled } from "@/lib/client/ai";
import { useDialogs } from "@/lib/client/dialogs";
import { fmtDateShort } from "@/lib/shared/logic";
import type { AiMemoryItem } from "@/lib/shared/types";

/** Settings → "AI memory": the facts the assistant saved, each deletable, plus "Clear all". */
export default function AiMemoryCard() {
  const enabled = useAiEnabled();
  const { confirm } = useDialogs();
  const [memory, setMemory] = useState<AiMemoryItem[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    api<{ memory: AiMemoryItem[] }>("/api/ai/memory")
      .then((r) => alive && setMemory(r.memory ?? []))
      .catch((err) => alive && setError(err instanceof ApiClientError ? err.message : "Couldn't load"));
    return () => {
      alive = false;
    };
  }, [enabled]);

  const forget = async (id: string | null) => {
    if (busy) return;
    if (id === null) {
      const ok = await confirm({
        title: "Clear everything AI knows about you?",
        message: "The assistant starts fresh. Your tasks and data are not touched.",
        confirmLabel: "Clear all",
        danger: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await api<{ memory: AiMemoryItem[] }>(id ? `/api/ai/memory/${encodeURIComponent(id)}` : "/api/ai/memory", { method: "DELETE" });
      setMemory(r.memory ?? []);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Couldn't delete");
    } finally {
      setBusy(false);
    }
  };

  if (!enabled) return null;
  return (
    <section className="settings-group" aria-labelledby="set-ai-memory" id="ai-memory">
      <h2 className="section-title" id="set-ai-memory">
        AI memory
      </h2>
      <div className="settings-card">
        <div className="field-head">
          <h4>What AI knows about you</h4>
          {!!memory?.length && (
            <button type="button" className="btn btn-sm btn-ghost danger-text" onClick={() => forget(null)} disabled={busy}>
              Clear all
            </button>
          )}
        </div>
        <p>Things you tell Ask AI that help it next time, like your work hours or goals. Delete anything you like.</p>
        {error && <p className="form-error">{error}</p>}
        {memory === null && !error && <p className="muted small">Loading…</p>}
        {memory?.length === 0 && <p className="muted small">Nothing yet.</p>}
        {!!memory?.length && (
          <ul className="rows memory-rows">
            {memory.map((m) => (
              <li key={m.id}>
                <span className="row-title">{m.text}</span>
                <span className="row-end">{m.at ? fmtDateShort(m.at) : ""}</span>
                <button
                  type="button"
                  className="icon-btn icon-btn-sm danger-hover"
                  onClick={() => forget(m.id)}
                  disabled={busy}
                  aria-label={`Forget "${m.text}"`}
                  title="Delete"
                >
                  <Trash2 />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
