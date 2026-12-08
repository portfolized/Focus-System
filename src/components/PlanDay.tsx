"use client";

import { useState } from "react";
import { Check, Plus, Sparkles, X, Zap } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { useToast } from "@/lib/client/toast";
import { useEscape } from "@/lib/client/escape";
import { planDay, useAiEnabled } from "@/lib/client/ai";
import { PREF, readPref, writePref } from "@/lib/client/prefs";
import { fmtDateShort, timeToMinutes } from "@/lib/shared/logic";
import type { TaskDTO } from "@/lib/shared/types";

export const MAX_PICKS = 3;

export interface DayPicks {
  date: string;
  ids: string[];
}

/** Open tasks worth considering for today: today's, overdue, then the goal queues. */
export function planCandidates(tasks: TaskDTO[], today: string) {
  const open = tasks.filter((t) => !t.completed);
  const byTime = (a: TaskDTO, b: TaskDTO) =>
    Number(b.isPriority) - Number(a.isPriority) || (timeToMinutes(a.startTime) ?? 9999) - (timeToMinutes(b.startTime) ?? 9999);
  return [
    ...open.filter((t) => t.dueDate === today).sort(byTime),
    ...open.filter((t) => t.dueDate !== null && t.dueDate < today).sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? "")),
    ...open.filter((t) => t.dueDate === null),
  ];
}

/** "Plan your day": pick up to three tasks, optionally with AI, then "Start my day". */
export default function PlanDay({ onClose }: { onClose: () => void }) {
  const { data, today, createTask, updateTask } = useStore();
  const toast = useToast();
  const aiEnabled = useAiEnabled();
  const candidates = planCandidates(data.tasks, today);
  const [picked, setPicked] = useState<string[]>(() => {
    const saved = readPref<DayPicks | null>(PREF.planPicks, null);
    if (saved?.date === today) return saved.ids.filter((id) => candidates.some((t) => t.id === id)).slice(0, MAX_PICKS);
    const main = candidates.find((t) => t.isPriority && t.dueDate === today);
    return main ? [main.id] : [];
  });
  const [note, setNote] = useState("");
  const [why, setWhy] = useState<Record<string, string>>({});
  const [ideas, setIdeas] = useState<{ title: string; why: string; added?: boolean }[]>([]);
  const [thinking, setThinking] = useState(false);
  const [busy, setBusy] = useState(false);
  useEscape(onClose);

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_PICKS ? p : [...p, id]));

  const suggest = async () => {
    if (thinking) return;
    setThinking(true);
    try {
      const plan = await planDay(note);
      const valid = plan.picks.filter((p) => candidates.some((t) => t.id === p.taskId));
      setWhy(Object.fromEntries(valid.map((p) => [p.taskId, p.why])));
      setPicked(valid.map((p) => p.taskId).slice(0, MAX_PICKS));
      setIdeas(plan.newTasks.slice(0, Math.max(0, MAX_PICKS - valid.length + 1)));
      if (!valid.length && !plan.newTasks.length) toast("No suggestions right now", "info");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not plan your day", "error");
    } finally {
      setThinking(false);
    }
  };

  const addIdea = async (i: number) => {
    const idea = ideas[i];
    if (!idea || idea.added || busy) return;
    setBusy(true);
    const task = await createTask({ title: idea.title, dueDate: today });
    setBusy(false);
    if (!task) return;
    setIdeas((all) => all.map((x, k) => (k === i ? { ...x, added: true } : x)));
    setWhy((w) => ({ ...w, [task.id]: idea.why }));
    setPicked((p) => (p.length < MAX_PICKS ? [...p, task.id] : p));
  };

  const start = async () => {
    if (!picked.length || busy) return;
    setBusy(true);
    await Promise.all(
      picked.map((id, i) => {
        const t = data.tasks.find((x) => x.id === id);
        if (!t) return null;
        const patch: { dueDate?: string; isPriority?: boolean } = {};
        if (t.dueDate !== today) patch.dueDate = today;
        if (i === 0 && !t.isPriority) patch.isPriority = true;
        return Object.keys(patch).length ? updateTask(id, patch) : null;
      }),
    );
    writePref<DayPicks>(PREF.planPicks, { date: today, ids: picked });
    setBusy(false);
    toast("Your day is planned", "success");
    onClose();
  };

  const metaFor = (t: TaskDTO) => {
    const g = t.goalId ? data.goals.find((x) => x.id === t.goalId) : null;
    const when = t.dueDate === null ? "Queue" : t.dueDate < today ? `Overdue · ${fmtDateShort(t.dueDate)}` : t.startTime ?? "";
    return { goal: g, when };
  };

  return (
    <div className="modal-overlay sheet-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal sheet plan-sheet" role="dialog" aria-modal="true" aria-labelledby="plan-title">
        <div className="modal-head">
          <div>
            <h3 id="plan-title">Plan your day</h3>
            <p className="muted small">Pick your 3 for today</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>

        <ul className="plan-list" aria-label="Tasks to pick from">
          {candidates.slice(0, 40).map((t) => {
            const on = picked.includes(t.id);
            const order = picked.indexOf(t.id);
            const full = !on && picked.length >= MAX_PICKS;
            const { goal, when } = metaFor(t);
            return (
              <li key={t.id}>
                <button
                  type="button"
                  className={`plan-item ${on ? "on" : ""}`}
                  role="checkbox"
                  aria-checked={on}
                  disabled={full}
                  onClick={() => toggle(t.id)}
                >
                  <span className={`check ${on ? "on" : ""}`} aria-hidden="true">
                    <Check />
                  </span>
                  <span className="plan-item-body">
                    <span className="plan-item-title">{t.title}</span>
                    {(goal || when) && (
                      <span className="plan-item-meta">
                        {goal && (
                          <span className="meta meta-goal">
                            <i style={{ background: goal.color }} />
                            {goal.title}
                          </span>
                        )}
                        {when && <span className="meta">{when}</span>}
                      </span>
                    )}
                    {why[t.id] && (
                      <span className="plan-why">
                        <Sparkles aria-hidden="true" /> {why[t.id]}
                      </span>
                    )}
                  </span>
                  {order === 0 && (
                    <span className="plan-main" title="Becomes your main task">
                      <Zap aria-hidden="true" /> Main
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {ideas.length > 0 && (
          <div className="plan-ideas">
            <div className="eyebrow">
              <Sparkles aria-hidden="true" /> New ideas
            </div>
            {ideas.map((idea, i) => (
              <div className="plan-idea" key={`${idea.title}-${i}`}>
                <span className="plan-item-body">
                  <span className="plan-item-title">{idea.title}</span>
                  <span className="plan-why">{idea.why}</span>
                </span>
                {idea.added ? (
                  <span className="suggest-added" aria-label="Added">
                    <Check />
                  </span>
                ) : (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => addIdea(i)} disabled={busy}>
                    <Plus aria-hidden="true" /> Add
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="plan-note">
          <input
            type="text"
            placeholder="Anything to keep in mind? (optional)"
            aria-label="Note for today"
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && aiEnabled && suggest()}
          />
          {aiEnabled && (
            <button type="button" className="btn btn-secondary" onClick={suggest} disabled={thinking}>
              <Sparkles aria-hidden="true" /> {thinking ? "Thinking..." : "Suggest with AI"}
            </button>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Skip for today
          </button>
          <span className="spacer" />
          <span className="muted small plan-count">
            {picked.length} of {MAX_PICKS}
          </span>
          <button type="button" className="btn btn-primary" onClick={start} disabled={!picked.length || busy}>
            Start my day
          </button>
        </div>
      </div>
    </div>
  );
}
