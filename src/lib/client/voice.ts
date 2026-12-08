"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Voice in and out with the browser's Web Speech API: dictation (SpeechRecognition, Chrome / Edge /
 * Safari) and reading replies aloud (speechSynthesis). Callers hide the buttons where unsupported.
 */

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: { length: number; [i: number]: RecognitionResult };
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noop = () => () => {};

/** True when the browser can take dictation (false on the server and during hydration). */
export function useCanDictate() {
  return useSyncExternalStore(noop, () => !!recognitionCtor(), () => false);
}

/** True when the browser can read text aloud. */
export function useCanSpeak() {
  return useSyncExternalStore(noop, () => typeof window !== "undefined" && "speechSynthesis" in window, () => false);
}

/**
 * Dictation. `start` listens until the person stops talking (or `stop` is called, with
 * continuous: true); `interim` is the live, not yet final text.
 */
export function useDictation({ continuous = false }: { continuous?: boolean } = {}) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<Recognition | null>(null);

  const stop = useCallback(() => {
    rec.current?.stop();
  }, []);

  const start = useCallback(
    (onFinal: (text: string) => void) => {
      const Ctor = recognitionCtor();
      if (!Ctor) return;
      rec.current?.abort();
      const r = new Ctor();
      r.lang = typeof navigator !== "undefined" ? navigator.language : "en-US";
      r.continuous = continuous;
      r.interimResults = true;
      r.onresult = (e) => {
        let live = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) onFinal(res[0].transcript.trim());
          else live += res[0].transcript;
        }
        setInterim(live.trim());
      };
      r.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") setError("Microphone access is blocked");
        else if (e.error !== "no-speech" && e.error !== "aborted") setError("Couldn't hear that. Try again.");
      };
      r.onend = () => {
        setListening(false);
        setInterim("");
        if (rec.current === r) rec.current = null;
      };
      rec.current = r;
      setError("");
      setInterim("");
      try {
        r.start();
        setListening(true);
      } catch {
        setListening(false);
      }
    },
    [continuous],
  );

  useEffect(() => () => rec.current?.abort(), []);

  return { listening, interim, error, start, stop };
}

// ---------------------------------------------------------------- reading aloud

/** Reads [text] aloud, replacing anything still being read. Calls onEnd when it finishes. */
export function speak(text: string, onEnd?: () => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.slice(0, 3000));
  u.lang = navigator.language || "en-US";
  u.rate = 1.02;
  if (onEnd) u.onend = () => onEnd();
  window.speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}

/** localStorage key of "Read replies aloud" (off by default). */
export const SPEAK_PREF = "fs-ai-speak";
