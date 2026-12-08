"use client";

import { useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import { useAiEnabled } from "@/lib/client/ai";
import { openChat, sendChat, useChat } from "@/lib/client/chat";

/** Small "Talk to AI" card on Today: typing here opens the Ask AI panel with the message sent. */
export default function TalkToAi() {
  const enabled = useAiEnabled();
  const { pending } = useChat();
  const [text, setText] = useState("");
  if (!enabled) return null;

  const submit = () => {
    const value = text.trim();
    if (!value) return openChat();
    if (pending) return openChat();
    setText("");
    sendChat(value);
  };

  return (
    <section className="talk-ai" aria-labelledby="talk-ai-title">
      <div className="talk-ai-text">
        <h2 id="talk-ai-title">
          <Sparkles aria-hidden="true" /> Talk to AI
        </h2>
        <p>Ask what to do next, plan your day or check your spending</p>
      </div>
      <form
        className="talk-ai-input"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          type="text"
          value={text}
          maxLength={4000}
          placeholder="Ask anything…"
          aria-label="Ask AI anything"
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="icon-btn" aria-label={text.trim() ? "Send to AI" : "Open Ask AI"} title="Ask AI">
          <ArrowUp />
        </button>
      </form>
    </section>
  );
}
