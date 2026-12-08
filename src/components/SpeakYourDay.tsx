"use client";

import { useState } from "react";
import { Mic, Sparkles, X } from "lucide-react";
import { useAiEnabled } from "@/lib/client/ai";
import { useEscape } from "@/lib/client/escape";
import { BrainDump } from "./AiReview";

export const AI_ADD_HINT = "Tip: type or say several tasks, AI splits and schedules them";

type Mode = "listen" | "submit" | "idle";

/**
 * "Add with AI" + mic next to an add-task input. Plain Enter / Add still adds one task the normal
 * way; these send the text (or speech) to quick-add and show a review list first.
 */
export function AiAddButtons({ text, onUsed, goalId = null }: { text: string; onUsed?: () => void; goalId?: string | null }) {
  const enabled = useAiEnabled();
  const [open, setOpen] = useState<{ mode: Mode; text: string } | null>(null);
  if (!enabled) return null;
  return (
    <>
      <button
        type="button"
        className="btn btn-sm btn-ghost ai-add-btn"
        onClick={() => setOpen({ mode: text.trim() ? "submit" : "idle", text })}
        title="Add with AI: several tasks at once, with times"
      >
        <Sparkles aria-hidden="true" /> <span>Add with AI</span>
      </button>
      <button
        type="button"
        className="mic-btn mic-btn-sm"
        onClick={() => setOpen({ mode: "listen", text })}
        aria-label="Speak your day"
        title="Speak your day"
      >
        <Mic />
      </button>
      {open && (
        <SpeakSheet
          initialText={open.text}
          mode={open.mode}
          goalId={goalId}
          onClose={(added) => {
            setOpen(null);
            if (added) onUsed?.();
          }}
        />
      )}
    </>
  );
}

export function SpeakSheet({
  onClose,
  initialText = "",
  mode = "listen",
  goalId = null,
}: {
  onClose: (added: boolean) => void;
  initialText?: string;
  mode?: Mode;
  goalId?: string | null;
}) {
  useEscape(() => onClose(false));
  return (
    <div className="modal-overlay fin-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose(false)}>
      <div className="modal fin-sheet speak-sheet" role="dialog" aria-modal="true" aria-labelledby="speak-title">
        <div className="modal-head">
          <div>
            <h3 id="speak-title">{goalId ? "Add with AI" : "Speak your day"}</h3>
            <p className="muted small">Tasks, times and money in one go. You review everything before it&apos;s added.</p>
          </div>
          <button className="icon-btn" onClick={() => onClose(false)} aria-label="Close">
            <X />
          </button>
        </div>
        <BrainDump
          schedule
          goalId={goalId}
          initialText={initialText}
          autoSubmit={mode === "submit"}
          autoListen={mode === "listen"}
          placeholder="Say or type everything on your mind…"
          onDone={() => onClose(true)}
        />
      </div>
    </div>
  );
}

/** Empty Today: an inviting place to dump the whole day at once. */
export function SpeakDayCard() {
  const enabled = useAiEnabled();
  const [text, setText] = useState("");
  const [open, setOpen] = useState<Mode | null>(null);
  if (!enabled) return null;
  return (
    <section className="speak-card" aria-labelledby="speak-card-title">
      <button type="button" className="mic-btn mic-btn-lg" onClick={() => setOpen("listen")} aria-label="Speak your day">
        <Mic />
      </button>
      <div className="speak-card-body">
        <h2 id="speak-card-title">Speak your day</h2>
        <p>Say everything on your mind. AI splits it into tasks and fits them around your day.</p>
        <form
          className="speak-card-input"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) setOpen("submit");
          }}
        >
          <input
            type="text"
            value={text}
            maxLength={20000}
            placeholder="Say or type everything on your mind…"
            aria-label="Say or type everything on your mind"
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="btn btn-sm btn-primary" disabled={!text.trim()}>
            <Sparkles aria-hidden="true" /> Add with AI
          </button>
        </form>
      </div>
      {open && (
        <SpeakSheet
          mode={open}
          initialText={text}
          onClose={(added) => {
            setOpen(null);
            if (added) setText("");
          }}
        />
      )}
    </section>
  );
}
