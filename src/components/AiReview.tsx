"use client";

import { useEffect, useState } from "react";
import { Check, Mic, Sparkles, Square, X } from "lucide-react";
import { api, ApiClientError } from "@/lib/client/api";
import { useRunAiActions } from "@/lib/client/aiActions";
import { validAction } from "@/lib/client/chat";
import { useToast } from "@/lib/client/toast";
import { useCanDictate, useDictation } from "@/lib/client/voice";
import type { AiAction } from "@/lib/shared/types";

export interface AiProposal {
  summary: string;
  actions: AiAction[];
}

/** Puts a proposed new task into [goalId] unless the AI already chose a goal. */
function withGoal(a: AiAction, goalId: string): AiAction {
  if (a.type !== "create_task") return a;
  return {
    ...a,
    requests: a.requests.map((r) =>
      r.method === "POST" && r.path === "/api/tasks" && r.body && !r.body.goalId ? { ...r, body: { ...r.body, goalId } } : r,
    ),
  };
}

/** Cleans a { summary, actions } answer from the server. */
export function toProposal(r: { summary?: string; actions?: unknown[] }): AiProposal {
  return { summary: (r.summary ?? "").trim(), actions: (r.actions ?? []).filter(validAction) };
}

/**
 * Review list for AI proposals ("Speak your day", goal plans): every item checked by default,
 * removable, and "Add all" runs the checked ones through the normal endpoints.
 */
export function AiReview({
  proposal,
  onDone,
  onBack,
}: {
  proposal: AiProposal;
  /** Everything checked ran fine. */
  onDone: (count: number) => void;
  onBack?: () => void;
}) {
  const { runAll } = useRunAiActions();
  const [items, setItems] = useState(proposal.actions);
  const [checked, setChecked] = useState(() => new Set(proposal.actions.map((a) => a.id)));
  const [status, setStatus] = useState<Record<string, "done" | string>>({});
  const [busy, setBusy] = useState(false);

  const todo = items.filter((a) => checked.has(a.id) && status[a.id] !== "done");

  const addAll = async () => {
    if (busy || !todo.length) return;
    setBusy(true);
    const results = await runAll(todo, (id, r) => setStatus((s) => ({ ...s, [id]: r.ok ? "done" : r.error })));
    setBusy(false);
    const failed = [...results.values()].filter((r) => !r.ok).length;
    if (!failed) onDone(results.size);
  };

  return (
    <div className="ai-review">
      {proposal.summary && <p className="ai-review-summary">{proposal.summary}</p>}
      {items.length === 0 ? (
        <p className="muted small">Nothing to add from that. Try saying it another way.</p>
      ) : (
        <ul className="ai-review-list">
          {items.map((a) => {
            const st = status[a.id];
            const done = st === "done";
            return (
              <li key={a.id} className={done ? "done" : ""}>
                <label>
                  {done ? (
                    <span className="check on" aria-hidden="true">
                      <Check />
                    </span>
                  ) : (
                    <input
                      type="checkbox"
                      checked={checked.has(a.id)}
                      disabled={busy}
                      onChange={(e) =>
                        setChecked((c) => {
                          const n = new Set(c);
                          if (e.target.checked) n.add(a.id);
                          else n.delete(a.id);
                          return n;
                        })
                      }
                    />
                  )}
                  <span className="ai-review-label">
                    {a.label}
                    {st && !done && <span className="form-error">{st}</span>}
                  </span>
                </label>
                {!done && (
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    onClick={() => setItems((all) => all.filter((x) => x.id !== a.id))}
                    aria-label={`Remove "${a.label}"`}
                    title="Remove"
                    disabled={busy}
                  >
                    <X />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="modal-actions">
        {onBack && (
          <button type="button" className="btn btn-ghost" onClick={onBack} disabled={busy}>
            Back
          </button>
        )}
        <span className="spacer" />
        <button type="button" className="btn btn-primary" onClick={addAll} disabled={busy || !todo.length}>
          {busy ? "Adding…" : "Add all"}
        </button>
      </div>
    </div>
  );
}

/**
 * Say or type everything at once; the AI splits it into tasks (with time slots when [schedule])
 * and money entries, shown in a review list.
 */
export function BrainDump({
  schedule,
  placeholder,
  onDone,
  autoListen = false,
  initialText = "",
  autoSubmit = false,
  goalId = null,
}: {
  schedule: boolean;
  placeholder: string;
  onDone: () => void;
  autoListen?: boolean;
  initialText?: string;
  /** Send [initialText] right away ("Add with AI"). */
  autoSubmit?: boolean;
  /** Tasks proposed here belong to this goal (goal pages). */
  goalId?: string | null;
}) {
  const toast = useToast();
  const canDictate = useCanDictate();
  const dictation = useDictation({ continuous: true });
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [proposal, setProposal] = useState<AiProposal | null>(null);

  const listen = () => {
    if (dictation.listening) return dictation.stop();
    if (dictation.busy) return;
    dictation.start((said) => said && setText((t) => (t.trim() ? `${t.trim()}, ${said}` : said)));
  };

  // "Speak your day" opens straight into listening where dictation works.
  useEffect(() => {
    if (!autoListen || autoSubmit || !canDictate) return;
    const t = setTimeout(listen, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoListen, canDictate]);

  const submit = async (override?: string) => {
    const value = (override ?? text).trim();
    if (!value || busy) return;
    dictation.stop();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ summary?: string; actions?: unknown[] }>("/api/ai/quick-add", {
        method: "POST",
        body: { text: value.slice(0, 20000), schedule },
      });
      const p = toProposal(r);
      setProposal(goalId ? { ...p, actions: p.actions.map((a) => withGoal(a, goalId)) } : p);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!autoSubmit || !initialText.trim()) return;
    const t = setTimeout(() => submit(initialText), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (proposal) {
    return (
      <AiReview
        proposal={proposal}
        onBack={() => setProposal(null)}
        onDone={(n) => {
          toast(`Added ${n} item${n === 1 ? "" : "s"}`, "success");
          onDone();
        }}
      />
    );
  }

  return (
    <div className="brain-dump">
      <div className="brain-input">
        <textarea
          autoFocus={!autoListen || !canDictate}
          rows={4}
          maxLength={20000}
          value={text}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit();
          }}
        />
        {canDictate && (
          <button
            type="button"
            className={`mic-btn ${dictation.listening ? "on" : ""}`}
            onClick={listen}
            aria-label={dictation.listening ? "Stop listening" : "Speak"}
            aria-pressed={dictation.listening}
            title={dictation.listening ? "Stop" : "Speak"}
            disabled={dictation.busy}
          >
            {dictation.listening ? <Square /> : <Mic />}
          </button>
        )}
      </div>
      {(dictation.listening || dictation.busy || dictation.interim) && (
        <p className="listening-line" aria-live="polite">
          <span className="rec-dot" aria-hidden="true" /> {dictation.interim || "Listening…"}
        </p>
      )}
      {(dictation.error || error) && (
        <p className="form-error" role="alert">
          {error || dictation.error}
        </p>
      )}
      <div className="modal-actions">
        <span className="spacer" />
        <button type="button" className="btn btn-primary" onClick={() => submit()} disabled={busy || dictation.busy || !text.trim()}>
          <Sparkles aria-hidden="true" /> {busy ? "Thinking…" : "Add with AI"}
        </button>
      </div>
    </div>
  );
}
