"use client";

import { useState, type ReactNode } from "react";
import { Check, Plus, Sparkles, X } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { useToast } from "@/lib/client/toast";
import { suggestTasks, useAiEnabled, type TaskSuggestion } from "@/lib/client/ai";

/**
 * "Suggest tasks" (Claude via the backend). Nothing is saved until the user adds a suggestion.
 * dueDate null = the goal's queue.
 */
export default function SuggestTasks({
  goalId,
  dueDate,
  extra,
}: {
  goalId: string | null;
  dueDate: string | null;
  /** More AI buttons shown in the same compact row (e.g. "Plan with AI"). */
  extra?: ReactNode;
}) {
  const enabled = useAiEnabled();
  const { createTask } = useStore();
  const toast = useToast();
  const [items, setItems] = useState<TaskSuggestion[] | null>(null);
  const [added, setAdded] = useState<Set<number>>(() => new Set());
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!enabled) return null;

  const load = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const list = await suggestTasks(goalId);
      setItems(list);
      setAdded(new Set());
      if (!list.length) toast("No suggestions right now", "info");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not get suggestions", "error");
    } finally {
      setLoading(false);
    }
  };

  const addOne = async (i: number) => {
    const s = items?.[i];
    if (!s || added.has(i)) return false;
    const task = await createTask({ title: s.title, goalId, dueDate, eisenhower: s.eisenhower });
    if (task) setAdded((prev) => new Set(prev).add(i));
    return !!task;
  };

  const add = async (i: number) => {
    if (busy) return;
    setBusy(true);
    if (await addOne(i)) toast(dueDate === null ? "Added to the queue" : "Task added", "success");
    setBusy(false);
  };

  const addAll = async () => {
    if (!items || busy) return;
    setBusy(true);
    let count = 0;
    for (let i = 0; i < items.length; i++) if (await addOne(i)) count++;
    setBusy(false);
    if (count) toast(`Added ${count} task${count === 1 ? "" : "s"}`, "success");
  };

  if (!items || items.length === 0) {
    const button = (
      <button type="button" className="btn btn-ghost btn-sm suggest-btn" onClick={load} disabled={loading}>
        <Sparkles /> {loading ? "Thinking..." : "Suggest tasks"}
      </button>
    );
    return extra ? (
      <div className="ai-row">
        {button}
        {extra}
      </div>
    ) : (
      button
    );
  }

  const left = items.filter((_, i) => !added.has(i)).length;

  return (
    <div className="suggest" aria-live="polite">
      <div className="suggest-head">
        <span className="eyebrow">
          <Sparkles /> Suggestions
        </span>
        <span className="spacer" />
        {extra}
        {left > 1 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={addAll} disabled={busy}>
            Add all
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={load} disabled={loading || busy}>
          {loading ? "Thinking..." : "More"}
        </button>
        <button type="button" className="icon-btn icon-btn-xs" onClick={() => setItems(null)} aria-label="Close suggestions">
          <X />
        </button>
      </div>
      <ul className="suggest-list">
        {items.map((s, i) => (
          <li key={`${s.title}-${i}`} className={added.has(i) ? "added" : ""}>
            <span className="suggest-title">{s.title}</span>
            <span className="muted small">
              {s.sessions} session{s.sessions === 1 ? "" : "s"}
            </span>
            {added.has(i) ? (
              <span className="suggest-added" aria-label="Added">
                <Check />
              </span>
            ) : (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => add(i)} disabled={busy}>
                <Plus /> Add
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
