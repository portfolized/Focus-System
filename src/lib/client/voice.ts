"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { readPref, writePref } from "./prefs";

/**
 * Voice in and out.
 *
 * Dictation has two engines:
 *  - the browser's own SpeechRecognition (Chrome, Edge, Safari): live text while you talk, but it
 *    needs the browser vendor's speech service, which several browsers block or don't ship;
 *  - an on-device model (Whisper tiny in /voice-worker.js, about 40 MB, downloaded once): works in
 *    every modern browser and keeps the audio on the device. Used where the first one is missing,
 *    and from then on in a browser where the first one failed.
 *
 * Reading replies aloud uses speechSynthesis.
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

/** The on-device model needs a microphone, a recorder and a worker. */
function deviceSupported() {
  return (
    typeof window !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined" &&
    typeof Worker !== "undefined" &&
    typeof WebAssembly !== "undefined"
  );
}

/** localStorage: "device" once the browser's own recognizer failed here. */
const ENGINE_PREF = "fs-voice-engine";
/** Errors that mean the browser's speech service is not usable (not "you said nothing"). */
const SERVICE_ERRORS = new Set(["network", "service-not-allowed", "language-not-supported", "audio-capture"]);

const MIC_BLOCKED = "Microphone access is blocked. Allow it in your browser's site settings.";

const noop = () => () => {};

/** True when the browser can take dictation (false on the server and during hydration). */
export function useCanDictate() {
  return useSyncExternalStore(noop, () => !!recognitionCtor() || deviceSupported(), () => false);
}

/** True when the browser can read text aloud. */
export function useCanSpeak() {
  return useSyncExternalStore(noop, () => typeof window !== "undefined" && "speechSynthesis" in window, () => false);
}

// ---------------------------------------------------------------- on-device model

type WorkerMessage =
  | { type: "progress"; pct: number }
  | { type: "ready" }
  | { type: "result"; id: number; text: string }
  | { type: "error"; id: number | null; message: string };

let worker: Worker | null = null;
let modelReady = false;
let modelPct = 0;
let nextId = 1;
const waiting = new Map<number, { resolve: (text: string) => void; reject: (err: Error) => void }>();
const progressListeners = new Set<() => void>();

function voiceWorker() {
  if (worker) return worker;
  worker = new Worker("/voice-worker.js", { type: "module" });
  worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
    const m = e.data;
    if (m.type === "progress") modelPct = m.pct;
    else if (m.type === "ready") modelReady = true;
    else if (m.type === "result") {
      waiting.get(m.id)?.resolve(m.text);
      waiting.delete(m.id);
    } else if (m.type === "error") {
      if (m.id === null) return;
      waiting.get(m.id)?.reject(new Error(m.message));
      waiting.delete(m.id);
    }
    progressListeners.forEach((l) => l());
  };
  worker.onerror = () => {
    // The worker script could not load (offline on first use): fail whatever is waiting and
    // start fresh next time.
    waiting.forEach((w) => w.reject(new Error("worker failed")));
    waiting.clear();
    worker?.terminate();
    worker = null;
    modelReady = false;
  };
  return worker;
}

/** Starts downloading the model (no-op when it is already there). */
function warmUp(lang: string) {
  voiceWorker().postMessage({ type: "load", lang });
}

function transcribe(audio: Float32Array, lang: string) {
  return new Promise<string>((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    voiceWorker().postMessage({ type: "transcribe", id, audio, lang }, [audio.buffer]);
  });
}

/** Recorded audio as 16 kHz mono samples, the format the model wants. */
async function toSamples(blob: Blob) {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx({ sampleRate: 16000 });
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const out = new Float32Array(decoded.length);
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      const data = decoded.getChannelData(c);
      for (let i = 0; i < data.length; i++) out[i] += data[i] / decoded.numberOfChannels;
    }
    return out;
  } finally {
    void ctx.close();
  }
}

interface Recording {
  /** Stops and resolves `done` with the audio. */
  stop: () => void;
  /** Stops and throws the audio away. */
  cancel: () => void;
  /** The audio, or null when nothing was said. */
  done: Promise<Blob | null>;
}

/**
 * Records the microphone until `stop`, until the person has been quiet for [quietMs] after
 * speaking, or until nothing was said for 8 seconds.
 */
async function record(quietMs: number): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const buf = new Float32Array(analyser.fftSize);

  let spoke = false;
  let cancelled = false;
  let quietSince = performance.now();
  const startedAt = quietSince;
  // The room's own noise level, so a noisy fan is not taken for speech.
  let floor = 0.004;

  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const level = Math.sqrt(sum / buf.length);
    const now = performance.now();
    if (level > Math.max(0.012, floor * 3)) {
      spoke = true;
      quietSince = now;
    } else {
      floor = floor * 0.95 + level * 0.05;
    }
    if (spoke ? now - quietSince > quietMs : now - startedAt > 8000) stop();
    else if (now - startedAt > 120_000) stop();
  }, 100);

  const done = new Promise<Blob | null>((resolve) => {
    recorder.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      resolve(cancelled || !spoke || !chunks.length ? null : new Blob(chunks, { type: recorder.mimeType }));
    };
  });

  function stop() {
    if (recorder.state !== "inactive") recorder.stop();
  }
  recorder.start(250);
  return {
    stop,
    cancel: () => {
      cancelled = true;
      stop();
    },
    done,
  };
}

// ---------------------------------------------------------------- dictation

/**
 * Dictation. `start` listens until the person stops talking (or `stop` is called, with
 * continuous: true). `interim` is the line to show meanwhile: the live text with the browser's
 * recognizer, or what is going on ("Getting voice ready… 40%") with the on-device model.
 * `busy` is true while the on-device model turns the recording into text.
 */
export function useDictation({ continuous = false }: { continuous?: boolean } = {}) {
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<Recognition | null>(null);
  const recording = useRef<Recording | null>(null);
  /** Bumped on every start / unmount: a stale run must not touch the state. */
  const run = useRef(0);

  const stop = useCallback(() => {
    rec.current?.stop();
    recording.current?.stop();
  }, []);

  const startDevice = useCallback(
    async (onFinal: (text: string) => void) => {
      const me = ++run.current;
      const live = () => run.current === me;
      const lang = navigator.language || "en-US";
      setError("");
      setInterim("");
      try {
        warmUp(lang);
        const r = await record(continuous ? 3000 : 1600);
        if (!live()) return r.cancel();
        recording.current = r;
        setListening(true);
        const blob = await r.done;
        if (!live()) return;
        recording.current = null;
        setListening(false);
        if (!blob) {
          setError("Couldn't hear anything. Check your microphone and try again.");
          return;
        }
        setBusy(true);
        const status = () => {
          if (live()) setInterim(modelReady ? "Writing down what you said…" : `Getting voice ready (one time, about 40 MB)… ${modelPct}%`);
        };
        progressListeners.add(status);
        status();
        try {
          const text = await transcribe(await toSamples(blob), lang);
          if (!live()) return;
          if (text) onFinal(text);
          else setError("Couldn't make that out. Try again a little closer to the microphone.");
        } finally {
          progressListeners.delete(status);
        }
      } catch (err) {
        if (!live()) return;
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "SecurityError") setError(MIC_BLOCKED);
        else if (name === "NotFoundError" || name === "NotReadableError") setError("No working microphone was found.");
        else setError("Voice didn't work this time. Check your connection and try again.");
      } finally {
        if (live()) {
          recording.current = null;
          setListening(false);
          setBusy(false);
          setInterim("");
        }
      }
    },
    [continuous],
  );

  const start = useCallback(
    (onFinal: (text: string) => void) => {
      const Ctor = recognitionCtor();
      const canDevice = deviceSupported();
      if (!Ctor && !canDevice) return;
      rec.current?.abort();
      recording.current?.cancel();
      if (!Ctor || (canDevice && readPref<string>(ENGINE_PREF, "browser") === "device")) {
        void startDevice(onFinal);
        return;
      }

      const me = ++run.current;
      let failedOver = false;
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
        if (run.current !== me) return;
        if (e.error === "not-allowed") setError(MIC_BLOCKED);
        else if (SERVICE_ERRORS.has(e.error) && canDevice) {
          // This browser's speech service doesn't work: use the on-device model from now on.
          failedOver = true;
          writePref(ENGINE_PREF, "device");
          void startDevice(onFinal);
        } else if (e.error !== "no-speech" && e.error !== "aborted") setError("Couldn't hear that. Try again.");
      };
      r.onend = () => {
        if (rec.current === r) rec.current = null;
        if (failedOver || run.current !== me) return;
        setListening(false);
        setInterim("");
      };
      rec.current = r;
      setError("");
      setInterim("");
      try {
        r.start();
        setListening(true);
      } catch {
        setListening(false);
        if (canDevice) void startDevice(onFinal);
      }
    },
    [continuous, startDevice],
  );

  useEffect(
    () => () => {
      run.current++;
      rec.current?.abort();
      recording.current?.cancel();
    },
    [],
  );

  return { listening, busy, interim, error, start, stop };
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
