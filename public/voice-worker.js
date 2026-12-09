// On-device speech to text: a small Whisper model (about 40 MB, downloaded once and then kept by
// the browser) running in this worker with WebAssembly. No audio leaves the device.
// Loaded as a module worker by src/lib/client/voice.ts.
import { pipeline } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";

let loading = null;
let english = true;

function load(lang) {
  const wantEnglish = !lang || lang.toLowerCase().startsWith("en");
  if (loading && wantEnglish === english) return loading;
  english = wantEnglish;
  const files = new Map();
  loading = pipeline("automatic-speech-recognition", english ? "onnx-community/whisper-tiny.en" : "onnx-community/whisper-tiny", {
    dtype: "q8",
    device: "wasm",
    progress_callback: (p) => {
      if (p.status !== "progress" || !p.total) return;
      files.set(p.file, [p.loaded, p.total]);
      let loaded = 0;
      let total = 0;
      for (const [l, t] of files.values()) {
        loaded += l;
        total += t;
      }
      // Only the two big model files matter for the bar.
      if (total > 5_000_000) self.postMessage({ type: "progress", pct: Math.min(99, Math.round((loaded / total) * 100)) });
    },
  });
  loading.then(
    () => self.postMessage({ type: "ready" }),
    () => {
      loading = null;
    },
  );
  return loading;
}

/** Whisper writes sounds as tags ("[BLANK_AUDIO]", "(music)"): drop them. */
function clean(text) {
  return text
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === "load") {
      await load(m.lang);
    } else if (m.type === "transcribe") {
      const asr = await load(m.lang);
      const options = { chunk_length_s: 30, stride_length_s: 5 };
      if (!english) {
        options.task = "transcribe";
        // No language given: Whisper detects it from the audio.
      }
      const out = await asr(m.audio, options);
      self.postMessage({ type: "result", id: m.id, text: clean(Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text) });
    }
  } catch (err) {
    self.postMessage({ type: "error", id: m.id ?? null, message: String(err && err.message ? err.message : err) });
  }
};
