"use client";

import { useState } from "react";
import { Sparkles, X } from "lucide-react";
import { api, ApiClientError } from "@/lib/client/api";
import { useAiEnabled } from "@/lib/client/ai";
import { useEscape } from "@/lib/client/escape";
import { useStore } from "@/lib/client/store";
import { useToast } from "@/lib/client/toast";
import { AiReview, toProposal, type AiProposal } from "./AiReview";

/** "Plan with AI" on a goal page: deadline + sessions a week in, a reviewable list of tasks out. */
export default function PlanGoal({ goalId, goalTitle }: { goalId: string; goalTitle: string }) {
  const enabled = useAiEnabled();
  const [open, setOpen] = useState(false);
  if (!enabled) return null;
  return (
    <>
      <button className="btn btn-sm btn-ghost" onClick={() => setOpen(true)}>
        <Sparkles aria-hidden="true" /> Plan with AI
      </button>
      {open && <PlanGoalSheet goalId={goalId} goalTitle={goalTitle} onClose={() => setOpen(false)} />}
    </>
  );
}

function PlanGoalSheet({ goalId, goalTitle, onClose }: { goalId: string; goalTitle: string; onClose: () => void }) {
  const { today } = useStore();
  const toast = useToast();
  const [deadline, setDeadline] = useState("");
  const [perWeek, setPerWeek] = useState(8);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [proposal, setProposal] = useState<AiProposal | null>(null);
  useEscape(onClose);

  const plan = async () => {
    if (busy) return;
    if (deadline && deadline < today) return setError("Pick a deadline from today on");
    setBusy(true);
    setError("");
    try {
      const r = await api<{ summary?: string; actions?: unknown[] }>("/api/ai/plan-goal", {
        method: "POST",
        body: { goalId, deadline: deadline || null, perWeek: Math.min(60, Math.max(1, Math.round(perWeek) || 1)), note: note.trim().slice(0, 500) },
      });
      setProposal(toProposal(r));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay fin-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal fin-sheet" role="dialog" aria-modal="true" aria-labelledby="plan-goal-title">
        <div className="modal-head">
          <div>
            <h3 id="plan-goal-title">Plan with AI</h3>
            <p className="muted small">{goalTitle}</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        {proposal ? (
          <AiReview
            proposal={proposal}
            onBack={() => setProposal(null)}
            onDone={(n) => {
              toast(`Added ${n} item${n === 1 ? "" : "s"}`, "success");
              onClose();
            }}
          />
        ) : (
          <>
            <div className="field-row">
              <div className="field">
                <label htmlFor="pg-deadline">Deadline</label>
                <input id="pg-deadline" type="date" min={today} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
                <small>Optional</small>
              </div>
              <div className="field">
                <label htmlFor="pg-week">Focus sessions a week</label>
                <input
                  id="pg-week"
                  type="number"
                  min={1}
                  max={60}
                  inputMode="numeric"
                  value={perWeek}
                  onChange={(e) => setPerWeek(Number(e.target.value))}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="pg-note">Anything to know?</label>
              <input
                id="pg-note"
                type="text"
                maxLength={500}
                placeholder="Optional, e.g. only weekday mornings"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && plan()}
              />
            </div>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="modal-actions">
              <span className="spacer" />
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={plan} disabled={busy}>
                {busy ? "Planning…" : "Make a plan"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
