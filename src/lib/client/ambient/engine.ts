"use client";

/**
 * Focus sounds, all generated with the Web Audio API (no audio files).
 * - Nature and noise sounds are rendered once into seamless looping buffers.
 * - Lo-fi beats, ambient pads and the binaural tone are played live, so they never repeat exactly.
 * The engine owns its own AudioContext, so pausing it never silences the app's pops and chimes.
 */

export type SoundId =
  | "rain"
  | "thunder"
  | "ocean"
  | "forest"
  | "fire"
  | "white"
  | "pink"
  | "brown"
  | "lofi"
  | "pads"
  | "binaural";

interface Voice {
  gain: GainNode;
  stop: () => void;
}

type Fill = (out: Float32Array, sr: number, rnd: () => number) => void;

const rand = () => Math.random();

// ---------------------------------------------------------------- tiny DSP helpers

function onePoleCoef(freq: number, sr: number) {
  return 1 - Math.exp((-2 * Math.PI * freq) / sr);
}

function whiteInto(out: Float32Array, rnd: () => number, amp = 1) {
  for (let i = 0; i < out.length; i++) out[i] = (rnd() * 2 - 1) * amp;
}

function pinkInto(out: Float32Array, rnd: () => number, amp = 1) {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < out.length; i++) {
    const w = rnd() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11 * amp;
    b6 = w * 0.115926;
  }
}

function brownInto(out: Float32Array, rnd: () => number, amp = 1) {
  let b = 0;
  for (let i = 0; i < out.length; i++) {
    b = (b + 0.02 * (rnd() * 2 - 1)) / 1.02;
    out[i] = b * 3.5 * amp;
  }
}

function lowpass(buf: Float32Array, freq: number, sr: number) {
  const a = onePoleCoef(freq, sr);
  let y = 0;
  for (let i = 0; i < buf.length; i++) buf[i] = y += a * (buf[i] - y);
}

function highpass(buf: Float32Array, freq: number, sr: number) {
  const a = onePoleCoef(freq, sr);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += a * (buf[i] - y);
    buf[i] = buf[i] - y;
  }
}

/** Smooth random curve (0..1) that loops over the buffer: control points every [step] seconds. */
function smoothCurve(len: number, sr: number, step: number, rnd: () => number) {
  const points = Math.max(2, Math.round(len / sr / step));
  const ctrl = Array.from({ length: points }, () => rnd());
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const pos = (i / len) * points;
    const k = Math.floor(pos);
    const f = pos - k;
    const a = ctrl[k % points];
    const b = ctrl[(k + 1) % points];
    const m = (1 - Math.cos(f * Math.PI)) / 2;
    out[i] = a + (b - a) * m;
  }
  return out;
}

/** Decaying sine "drop" / chirp added in place. */
function addTone(buf: Float32Array, sr: number, at: number, f0: number, f1: number, dur: number, amp: number) {
  const start = Math.floor(at * sr);
  const n = Math.floor(dur * sr);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const idx = (start + i) % buf.length;
    const t = i / n;
    const f = f0 + (f1 - f0) * t;
    phase += (2 * Math.PI * f) / sr;
    const env = Math.min(1, i / (0.002 * sr)) * Math.exp(-5 * t);
    buf[idx] += Math.sin(phase) * env * amp;
  }
}

/** Short noise click (crackles, drops). */
function addClick(buf: Float32Array, sr: number, at: number, dur: number, amp: number, rnd: () => number) {
  const start = Math.floor(at * sr);
  const n = Math.max(4, Math.floor(dur * sr));
  for (let i = 0; i < n; i++) {
    const idx = (start + i) % buf.length;
    buf[idx] += (rnd() * 2 - 1) * Math.exp((-6 * i) / n) * amp;
  }
}

// ---------------------------------------------------------------- sound recipes (one channel each)

const RECIPES: Partial<Record<SoundId, { seconds: number; fill: Fill }>> = {
  white: { seconds: 8, fill: (o, _sr, r) => whiteInto(o, r, 0.22) },
  pink: { seconds: 10, fill: (o, _sr, r) => pinkInto(o, r, 0.7) },
  brown: { seconds: 12, fill: (o, _sr, r) => brownInto(o, r, 0.9) },
  rain: {
    seconds: 24,
    fill: (o, sr, r) => {
      pinkInto(o, r, 0.9);
      highpass(o, 500, sr);
      lowpass(o, 7000, sr);
      // Light, uneven intensity so it breathes like real rain.
      const swell = smoothCurve(o.length, sr, 3, r);
      for (let i = 0; i < o.length; i++) o[i] *= 0.75 + 0.35 * swell[i];
      const drops = Math.floor((o.length / sr) * 26);
      for (let d = 0; d < drops; d++) {
        const f = 1800 + r() * 3800;
        addTone(o, sr, r() * (o.length / sr), f, f * 0.7, 0.006 + r() * 0.012, 0.03 + r() * r() * 0.14);
      }
    },
  },
  thunder: {
    seconds: 36,
    fill: (o, sr, r) => {
      pinkInto(o, r, 1.2);
      highpass(o, 350, sr);
      lowpass(o, 5200, sr);
      const drops = Math.floor((o.length / sr) * 40);
      for (let d = 0; d < drops; d++) {
        const f = 1500 + r() * 3200;
        addTone(o, sr, r() * (o.length / sr), f, f * 0.7, 0.008 + r() * 0.012, 0.03 + r() * r() * 0.16);
      }
      // Two rolling rumbles per loop.
      const rumble = new Float32Array(o.length);
      brownInto(rumble, r, 1);
      lowpass(rumble, 180, sr);
      for (const at of [4 + r() * 8, 20 + r() * 8]) {
        const s = Math.floor(at * sr);
        const len = Math.floor((5 + r() * 3) * sr);
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const env = Math.min(1, i / (0.4 * sr)) * Math.pow(1 - t, 2) * (0.7 + 0.3 * Math.sin(t * 40 * r()));
          const idx = (s + i) % o.length;
          o[idx] += rumble[idx] * env * 3.2;
        }
      }
    },
  },
  ocean: {
    seconds: 32,
    fill: (o, sr, r) => {
      const noise = new Float32Array(o.length);
      pinkInto(noise, r, 1);
      const brown = new Float32Array(o.length);
      brownInto(brown, r, 1);
      const period = 8; // 4 waves per loop, so the envelope loops seamlessly
      const phase = r() * 0.4;
      let y = 0;
      for (let i = 0; i < o.length; i++) {
        const t = i / sr / period + phase;
        const s = Math.sin(Math.PI * t);
        const env = 0.12 + 0.88 * Math.pow(s * s, 1.6);
        const a = 0.01 + 0.2 * env; // brighter at the crest
        y += a * (noise[i] * 0.8 + brown[i] * 0.5 - y);
        o[i] = y * (0.5 + 1.6 * env);
      }
    },
  },
  forest: {
    seconds: 30,
    fill: (o, sr, r) => {
      pinkInto(o, r, 1);
      const gust = smoothCurve(o.length, sr, 4, r);
      let y = 0;
      for (let i = 0; i < o.length; i++) {
        const a = 0.01 + 0.05 * gust[i];
        y += a * (o[i] - y);
        o[i] = y * (0.9 + 1.8 * gust[i]);
      }
      highpass(o, 120, sr);
      // A few distant birds.
      let t = 1 + r() * 3;
      while (t < o.length / sr - 1) {
        const base = 2600 + r() * 1800;
        const notes = 2 + Math.floor(r() * 3);
        for (let k = 0; k < notes; k++) addTone(o, sr, t + k * 0.13, base, base * (1.15 + r() * 0.3), 0.07, 0.025 + r() * 0.02);
        t += 3 + r() * 6;
      }
    },
  },
  fire: {
    seconds: 24,
    fill: (o, sr, r) => {
      brownInto(o, r, 0.8);
      lowpass(o, 900, sr);
      const flicker = smoothCurve(o.length, sr, 1.2, r);
      for (let i = 0; i < o.length; i++) o[i] *= 0.6 + 0.6 * flicker[i];
      const crackles = new Float32Array(o.length);
      let t = 0;
      while (t < o.length / sr) {
        // Crackles come in little clusters.
        const n = 1 + Math.floor(r() * 4);
        for (let k = 0; k < n; k++) addClick(crackles, sr, t + k * (0.01 + r() * 0.04), 0.002 + r() * 0.005, 0.05 + Math.pow(r(), 3) * 0.6, r);
        t += 0.05 + r() * 0.35;
      }
      highpass(crackles, 1200, sr);
      for (let i = 0; i < o.length; i++) o[i] += crackles[i];
    },
  },
};

// ---------------------------------------------------------------- engine

export class AmbientEngine {
  ctx: AudioContext;
  master: GainNode;
  private voices = new Map<SoundId, Voice>();
  private buffers = new Map<SoundId, AudioBuffer>();

  constructor() {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(this.ctx.destination);
  }

  setMaster(v: number) {
    this.master.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.05);
  }

  has(id: SoundId) {
    return this.voices.has(id);
  }

  playing() {
    return [...this.voices.keys()];
  }

  setVolume(id: SoundId, v: number) {
    const voice = this.voices.get(id);
    if (voice) voice.gain.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.08);
  }

  start(id: SoundId, volume: number) {
    if (this.voices.has(id)) return this.setVolume(id, volume);
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.master);
    const stopInner = id === "lofi" ? this.lofi(gain) : id === "pads" ? this.pads(gain) : id === "binaural" ? this.binaural(gain) : this.loop(id, gain);
    gain.gain.setTargetAtTime(volume * volume, this.ctx.currentTime, 0.6); // gentle fade in
    this.voices.set(id, {
      gain,
      stop: () => {
        const t = this.ctx.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setTargetAtTime(0, t, 0.25);
        setTimeout(() => {
          stopInner();
          gain.disconnect();
        }, 1200);
      },
    });
  }

  stop(id: SoundId) {
    this.voices.get(id)?.stop();
    this.voices.delete(id);
  }

  stopAll() {
    for (const id of [...this.voices.keys()]) this.stop(id);
  }

  suspend() {
    if (this.ctx.state === "running") this.ctx.suspend().catch(() => {});
  }

  resume() {
    if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
  }

  private buffer(id: SoundId) {
    const cached = this.buffers.get(id);
    if (cached) return cached;
    const recipe = RECIPES[id]!;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(recipe.seconds * sr);
    const fade = Math.floor(0.5 * sr);
    const buf = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const tmp = new Float32Array(len + fade);
      recipe.fill(tmp, sr, rand);
      // Equal-power crossfade of the tail into the head: a seamless loop.
      const out = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        if (i < fade) {
          const x = i / fade;
          out[i] = tmp[i] * Math.sin((x * Math.PI) / 2) + tmp[len + i] * Math.cos((x * Math.PI) / 2);
        } else out[i] = tmp[i];
      }
    }
    // Same loudness for every sound: scale to a fixed RMS, without letting peaks clip.
    let sum = 0;
    let peak = 0;
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        sum += d[i] * d[i];
        peak = Math.max(peak, Math.abs(d[i]));
      }
    }
    const rms = Math.sqrt(sum / (len * 2)) || 1;
    const scale = Math.min(0.11 / rms, 0.95 / (peak || 1));
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] *= scale;
    }
    this.buffers.set(id, buf);
    return buf;
  }

  private loop(id: SoundId, out: GainNode) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer(id);
    src.loop = true;
    src.connect(out);
    src.start();
    return () => {
      try {
        src.stop();
      } catch {}
      src.disconnect();
    };
  }

  /** Two sines 10 Hz apart, one per ear (alpha range), over a soft pink-noise bed. */
  private binaural(out: GainNode) {
    const c = this.ctx;
    const merger = c.createChannelMerger(2);
    const tone = c.createGain();
    tone.gain.value = 0.22;
    const l = c.createOscillator();
    const r = c.createOscillator();
    l.frequency.value = 200;
    r.frequency.value = 210;
    l.connect(merger, 0, 0);
    r.connect(merger, 0, 1);
    merger.connect(tone).connect(out);
    const bed = c.createBufferSource();
    bed.buffer = this.buffer("pink");
    bed.loop = true;
    const bedGain = c.createGain();
    bedGain.gain.value = 0.5;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 900;
    bed.connect(lp).connect(bedGain).connect(out);
    l.start();
    r.start();
    bed.start();
    return () => {
      [l, r, bed].forEach((n) => {
        try {
          n.stop();
        } catch {}
        n.disconnect();
      });
      merger.disconnect();
      tone.disconnect();
    };
  }

  /** Slowly evolving synth drone: detuned saws, a breathing filter and a soft echo. */
  private pads(out: GainNode) {
    const c = this.ctx;
    const CHORDS = [
      [48, 55, 62, 64, 71],
      [45, 52, 59, 60, 67],
      [41, 48, 55, 57, 64],
      [43, 50, 57, 59, 66],
      [40, 47, 55, 59, 62],
      [38, 45, 52, 57, 60],
    ];
    const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 700;
    filter.Q.value = 0.7;
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    lfo.frequency.value = 0.05;
    lfoGain.gain.value = 350;
    lfo.connect(lfoGain).connect(filter.frequency);
    const bus = c.createGain();
    bus.gain.value = 0.12;
    const delay = c.createDelay(2);
    delay.delayTime.value = 0.6;
    const fb = c.createGain();
    fb.gain.value = 0.4;
    const wet = c.createGain();
    wet.gain.value = 0.35;
    filter.connect(bus);
    bus.connect(out);
    bus.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(out);
    let chord = CHORDS[Math.floor(Math.random() * CHORDS.length)];
    const oscs = chord.flatMap((m, i) =>
      [-6, 6].map((cents) => {
        const o = c.createOscillator();
        o.type = i === 0 ? "triangle" : "sawtooth";
        o.frequency.value = hz(m);
        o.detune.value = cents;
        o.connect(filter);
        o.start();
        return { o, voice: i };
      }),
    );
    lfo.start();
    const change = () => {
      let next = chord;
      while (next === chord) next = CHORDS[Math.floor(Math.random() * CHORDS.length)];
      chord = next;
      const t = c.currentTime;
      for (const { o, voice } of oscs) o.frequency.setTargetAtTime(hz(chord[voice]), t, 2.5);
    };
    const timer = setInterval(change, 14000);
    return () => {
      clearInterval(timer);
      for (const { o } of oscs) {
        try {
          o.stop();
        } catch {}
        o.disconnect();
      }
      try {
        lfo.stop();
      } catch {}
      [lfo, lfoGain, filter, bus, delay, fb, wet].forEach((n) => n.disconnect());
    };
  }

  /** Generative lo-fi: ~70 bpm, a random walk through jazzy 7th chords, soft kick, rim and swung hats. */
  private lofi(out: GainNode) {
    const c = this.ctx;
    const bpm = 70;
    const beat = 60 / bpm;
    const warm = c.createBiquadFilter();
    warm.type = "lowpass";
    warm.frequency.value = 3200;
    warm.connect(out);
    const keysBus = c.createGain();
    keysBus.gain.value = 0.16;
    const keysLp = c.createBiquadFilter();
    keysLp.type = "lowpass";
    keysLp.frequency.value = 1700;
    keysBus.connect(keysLp).connect(warm);
    const drums = c.createGain();
    drums.gain.value = 0.5;
    drums.connect(warm);
    // Vinyl crackle bed.
    const vinyl = c.createBufferSource();
    vinyl.buffer = this.buffer("fire");
    vinyl.loop = true;
    const vinylHp = c.createBiquadFilter();
    vinylHp.type = "highpass";
    vinylHp.frequency.value = 2500;
    const vinylGain = c.createGain();
    vinylGain.gain.value = 0.12;
    vinyl.connect(vinylHp).connect(vinylGain).connect(warm);
    vinyl.start();
    const noise = this.buffer("white");
    const noiseScale = c.createGain();
    noiseScale.gain.value = 4; // the shared buffer is normalised quiet; drum hits want full-scale noise

    // Degrees in a major key: [semitones from tonic, chord quality]
    const DEG: [number, "maj7" | "m7" | "dom7"][] = [
      [0, "maj7"], [2, "m7"], [4, "m7"], [5, "maj7"], [7, "dom7"], [9, "m7"],
    ];
    const NEXT: number[][] = [[3, 5, 1, 2], [4, 3, 4], [5, 3], [0, 1, 4, 2], [0, 5, 2], [1, 3, 4]];
    const SHAPE = { maj7: [0, 4, 7, 11, 14], m7: [0, 3, 7, 10, 14], dom7: [0, 4, 7, 10, 14] };
    const KEYS = [60, 62, 63, 65, 57];
    let key = KEYS[Math.floor(Math.random() * KEYS.length)];
    let degree = 0;
    let bar = 0;
    const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

    const note = (t: number, midi: number, dur: number, vel: number) => {
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vel, t + 0.025);
      g.gain.exponentialRampToValueAtTime(vel * 0.45, t + 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(keysBus);
      for (const [type, mul, det] of [["sine", 1, -4], ["triangle", 0.35, 5]] as const) {
        const o = c.createOscillator();
        o.type = type;
        o.frequency.value = hz(midi);
        o.detune.value = det;
        const og = c.createGain();
        og.gain.value = mul;
        o.connect(og).connect(g);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    };
    const bass = (t: number, midi: number, dur: number) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = hz(midi);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(warm);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    const kick = (t: number, vel = 1) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      g.gain.setValueAtTime(0.9 * vel, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      o.connect(g).connect(drums);
      o.start(t);
      o.stop(t + 0.4);
    };
    const hit = (t: number, freq: number, type: BiquadFilterType, dur: number, vel: number) => {
      const s = c.createBufferSource();
      s.buffer = noise;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const g = c.createGain();
      g.gain.setValueAtTime(vel, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(noiseScale);
      s.start(t, Math.random() * 5);
      s.stop(t + dur + 0.02);
    };

    const scheduleBar = (t: number) => {
      if (bar % 16 === 0 && bar > 0 && Math.random() < 0.5) key = KEYS[Math.floor(Math.random() * KEYS.length)];
      const [semi, quality] = DEG[degree];
      const root = key + semi;
      // Voice the chord inside a comfortable range.
      const voicing = SHAPE[quality].map((i) => {
        let m = root + i;
        while (m > 74) m -= 12;
        while (m < 55) m += 12;
        return m;
      });
      const strum = (at: number, dur: number, vel: number) =>
        voicing.forEach((m, i) => note(at + i * 0.018, m, dur, vel * (0.9 + Math.random() * 0.2)));
      strum(t, beat * 2.6, 0.5);
      if (Math.random() < 0.6) strum(t + beat * 2.5, beat * 1.4, 0.32);
      let b = root - 24;
      while (b < 36) b += 12;
      bass(t, b, beat * 1.6);
      bass(t + beat * 2, Math.random() < 0.3 ? b + 7 : b, beat * 1.4);
      const swing = beat * 0.09;
      for (let i = 0; i < 4; i++) {
        const bt = t + i * beat;
        if (i === 0 || i === 2) kick(bt);
        if (i === 1 && Math.random() < 0.35) kick(bt + beat * 0.5 + swing, 0.6);
        if (i === 1 || i === 3) hit(bt, 1800, "bandpass", 0.16, 0.45);
        hit(bt, 7500, "highpass", 0.04, 0.12 + Math.random() * 0.05);
        if (Math.random() < 0.85) hit(bt + beat / 2 + swing, 7500, "highpass", 0.035, 0.07 + Math.random() * 0.05);
      }
      bar++;
      if (Math.random() < 0.8 || bar % 2 === 0) {
        const options = NEXT[degree];
        degree = options[Math.floor(Math.random() * options.length)];
      }
    };

    noiseScale.connect(drums);
    let nextBar = c.currentTime + 0.15;
    const tick = () => {
      // Look ahead far enough that background-tab timer throttling (1 s) never leaves a gap.
      while (nextBar < c.currentTime + 2) {
        scheduleBar(nextBar);
        nextBar += beat * 4;
      }
    };
    tick();
    const timer = setInterval(tick, 200);
    return () => {
      clearInterval(timer);
      try {
        vinyl.stop();
      } catch {}
      [vinyl, vinylHp, vinylGain, keysBus, keysLp, drums, noiseScale, warm].forEach((n) => n.disconnect());
    };
  }
}
