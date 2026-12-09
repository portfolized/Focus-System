"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, RotateCcw, Sparkles, Square, SquarePen, Volume2, VolumeX, X } from "lucide-react";
import { useAiEnabled } from "@/lib/client/ai";
import { useRunAiActions } from "@/lib/client/aiActions";
import { closeChat, markActionDone, newChat, openChat, retryChat, sendChat, useChat, type ChatMessage } from "@/lib/client/chat";
import { useEscape } from "@/lib/client/escape";
import { usePref } from "@/lib/client/prefs";
import { useStore } from "@/lib/client/store";
import { SPEAK_PREF, speak, stopSpeaking, useCanDictate, useCanSpeak, useDictation } from "@/lib/client/voice";
import type { AiAction } from "@/lib/shared/types";

export const SUGGESTIONS = ["What should I do now?", "Plan my day", "How's my spending?", "I'm stuck"];

/** The round "Ask AI" button (bottom right) and the chat panel it opens. Hidden when AI is off. */
export default function AskAi() {
  const enabled = useAiEnabled();
  const { data } = useStore();
  const chat = useChat();
  // Calm: no assistant button while a focus session is running.
  const focusing = data.focus.running && data.focus.mode === "work";

  if (!enabled) return null;
  return (
    <>
      {!focusing && !chat.open && (
        <button type="button" className="ask-fab" onClick={() => openChat()} aria-label="Ask AI" title="Ask AI" aria-haspopup="dialog">
          <Sparkles aria-hidden="true" />
        </button>
      )}
      {chat.open && (
        <ChatPanel
          key={chat.draftKey}
          draft={chat.draft}
          onClose={() => {
            stopSpeaking();
            closeChat();
            // Back to the button that opened the panel.
            setTimeout(() => document.querySelector<HTMLButtonElement>(".ask-fab")?.focus(), 0);
          }}
        />
      )}
    </>
  );
}

function ChatPanel({ draft, onClose }: { draft: string; onClose: () => void }) {
  const { messages, pending } = useChat();
  const [text, setText] = useState(draft);
  const [readAloud, setReadAloud] = usePref<boolean>(SPEAK_PREF, false);
  const canDictate = useCanDictate();
  const canSpeak = useCanSpeak();
  const dictation = useDictation();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // The reply already on screen when the panel opens is not read out.
  const spokenId = useRef(messages[messages.length - 1]?.id ?? "");
  useEscape(onClose);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  // Keep the newest message in view.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, pending, dictation.interim, dictation.listening, dictation.busy]);

  // Grow the input with its text (up to ~5 lines).
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
    el.style.overflowY = el.scrollHeight > 140 ? "auto" : "hidden";
  }, [text]);

  const send = (value = text, voice = false) => {
    if (!value.trim() || pending) return;
    setText("");
    sendChat(value, { voice });
  };

  const listen = () => {
    if (dictation.listening) return dictation.stop();
    if (dictation.busy) return;
    stopSpeaking();
    // Spoken messages are sent as soon as the person stops talking.
    dictation.start((said) => said && send(said, true));
  };

  const listenRef = useRef(listen);
  useEffect(() => {
    listenRef.current = listen;
  });

  // Read new replies aloud; hands-free: after reading a reply to a spoken message, listen again.
  const last = messages[messages.length - 1];
  const prev = messages[messages.length - 2];
  useEffect(() => {
    if (!readAloud || !canSpeak || !last || last.role !== "assistant" || last.error) return;
    if (spokenId.current === last.id) return;
    spokenId.current = last.id;
    const handsFree = !!prev?.voice && canDictate;
    speak(last.content, handsFree ? () => listenRef.current() : undefined);
  }, [last, prev, readAloud, canSpeak, canDictate]);

  return (
    <div className="ask-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="ask-panel" role="dialog" aria-modal="true" aria-labelledby="ask-title">
        <header className="ask-head">
          <h2 id="ask-title">
            <Sparkles aria-hidden="true" /> Ask AI
          </h2>
          <div className="ask-head-actions">
            {canSpeak && (
              <button
                type="button"
                className={`icon-btn ${readAloud ? "on" : ""}`}
                onClick={() => {
                  if (readAloud) stopSpeaking();
                  setReadAloud(!readAloud);
                }}
                aria-pressed={readAloud}
                aria-label="Read replies aloud"
                title={readAloud ? "Read replies aloud: on" : "Read replies aloud: off"}
              >
                {readAloud ? <Volume2 /> : <VolumeX />}
              </button>
            )}
            {messages.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  stopSpeaking();
                  newChat();
                  inputRef.current?.focus();
                }}
                disabled={pending}
              >
                <SquarePen aria-hidden="true" /> New chat
              </button>
            )}
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close" title="Close (Esc)">
              <X />
            </button>
          </div>
        </header>

        <div className="ask-list" ref={listRef} aria-live="polite">
          {messages.length === 0 && !pending && (
            <div className="ask-empty">
              <p>Ask what to do next, plan your day or check your spending. I can add tasks, log money and start a session for you.</p>
              <div className="chip-row">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" className="chip-btn" onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => (
            <Message key={m.id} message={m} onNavigate={onClose} />
          ))}
          {(dictation.listening || dictation.busy) && (
            <div className="ask-msg user listening">
              <p>{dictation.interim || "Listening…"}</p>
            </div>
          )}
          {pending && (
            <div className="ask-msg assistant">
              <span className="typing" role="status" aria-label="AI is typing">
                <i />
                <i />
                <i />
              </span>
            </div>
          )}
        </div>

        {dictation.error && (
          <p className="form-error ask-voice-error" role="alert">
            {dictation.error}
          </p>
        )}
        <form
          className="ask-input"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          {canDictate && (
            <button
              type="button"
              className={`mic-btn ${dictation.listening ? "on" : ""}`}
              onClick={listen}
              aria-label={dictation.listening ? "Stop listening" : "Speak"}
              aria-pressed={dictation.listening}
              title={dictation.listening ? "Stop" : "Speak"}
              disabled={pending || dictation.busy}
            >
              {dictation.listening ? <Square /> : <Mic />}
            </button>
          )}
          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            maxLength={4000}
            placeholder="Ask anything…"
            aria-label="Ask anything"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button type="submit" className="ask-send" aria-label="Send" title="Send" disabled={!text.trim() || pending}>
            <ArrowUp />
          </button>
        </form>
      </section>
    </div>
  );
}

function Message({ message: m, onNavigate }: { message: ChatMessage; onNavigate: () => void }) {
  const { runAll } = useRunAiActions();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [allBusy, setAllBusy] = useState(false);
  const actions = m.actions ?? [];
  const open = actions.filter((a) => !m.done?.includes(a.id));

  const doAll = async () => {
    if (allBusy || !open.length) return;
    setAllBusy(true);
    const results = await runAll(open, (id, r) => {
      if (r.ok) markActionDone(m.id, id);
      else setErrors((e) => ({ ...e, [id]: r.error }));
    });
    setAllBusy(false);
    if (open.some((a) => a.type === "start_focus" && results.get(a.id)?.ok)) onNavigate();
  };

  return (
    <div className={`ask-msg ${m.role} ${m.error ? "error" : ""}`}>
      {/* Plain text only: React escapes it; white-space: pre-wrap keeps the line breaks. */}
      <p>{m.content}</p>
      {m.error && (
        <button type="button" className="text-btn ask-retry" onClick={() => retryChat()}>
          <RotateCcw aria-hidden="true" /> Try again
        </button>
      )}
      {!!m.remembered?.length && (
        <p className="ask-noted">
          {m.remembered.map((r, i) => (
            <span key={i}>Noted: {r}</span>
          ))}
        </p>
      )}
      {actions.length > 0 && (
        <div className="ask-actions">
          {actions.map((a) => (
            <ActionButton
              key={a.id}
              action={a}
              done={!!m.done?.includes(a.id)}
              disabled={allBusy}
              error={errors[a.id]}
              onResult={(r) => {
                if (r.ok) {
                  markActionDone(m.id, a.id);
                  setErrors((e) => {
                    const next = { ...e };
                    delete next[a.id];
                    return next;
                  });
                  if (a.type === "start_focus") onNavigate();
                } else setErrors((e) => ({ ...e, [a.id]: r.error }));
              }}
            />
          ))}
          {actions.length >= 2 && open.length > 0 && (
            <button type="button" className="text-btn ask-do-all" onClick={doAll} disabled={allBusy}>
              {allBusy ? "Working…" : "Do all"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** One proposed action: its label as a button; runs through the normal endpoints, then "Done ✓". */
function ActionButton({
  action: a,
  done,
  disabled,
  error,
  onResult,
}: {
  action: AiAction;
  done: boolean;
  disabled: boolean;
  error?: string;
  onResult: (r: { ok: true } | { ok: false; error: string }) => void;
}) {
  const { run } = useRunAiActions();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const go = async () => {
    if (done || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const r = await run(a);
    busyRef.current = false;
    setBusy(false);
    onResult(r);
  };

  return (
    <div className="ask-action-wrap">
      <button type="button" className={`ask-action ${done ? "done" : ""}`} onClick={go} disabled={done || busy || disabled}>
        {done ? "Done ✓" : a.label}
      </button>
      {error && !done && <span className="form-error">{error}</span>}
    </div>
  );
}
