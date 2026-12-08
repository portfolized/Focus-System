"use client";

// Ported from shared.js: playChime / playAlarm (Web Audio, no assets needed).

let shared: AudioContext | null = null;

/** One AudioContext for the whole page (browsers limit how many can exist). */
export function audioCtx() {
  if (!shared || shared.state === "closed") {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    shared = new Ctor();
  }
  if (shared.state === "suspended") shared.resume().catch(() => {});
  return shared;
}
const ctx = audioCtx;

function sfxOn() {
  try {
    return localStorage.getItem("fs-sfx") !== "false";
  } catch {
    return true;
  }
}

/** Soft "pop" for a finished task: a quick sine drop plus a tiny airy click. */
export function playPop() {
  if (!sfxOn()) return;
  try {
    const c = ctx();
    const t = c.currentTime + 0.01;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.12);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.2);
    const o2 = c.createOscillator();
    const g2 = c.createGain();
    o2.type = "triangle";
    o2.frequency.setValueAtTime(1760, t + 0.05);
    g2.gain.setValueAtTime(0.0001, t + 0.05);
    g2.gain.exponentialRampToValueAtTime(0.06, t + 0.06);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o2.connect(g2).connect(c.destination);
    o2.start(t + 0.05);
    o2.stop(t + 0.18);
  } catch {}
}

/** Bright little arpeggio for bigger wins (day cleared, reward redeemed). */
export function playCheer() {
  if (!sfxOn()) return;
  try {
    const c = ctx();
    [659.25, 783.99, 987.77, 1318.5].forEach((freq, i) => {
      const t = c.currentTime + 0.02 + i * 0.07;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain).connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  } catch {}
}

export function playChime() {
  try {
    const c = ctx();
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.15, c.currentTime + i * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + i * 0.15 + 0.4);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(c.currentTime + i * 0.15);
      osc.stop(c.currentTime + i * 0.15 + 0.4);
    });
  } catch {}
}

export function playAlarm() {
  try {
    const c = ctx();
    const pattern = [
      { freq: 880, start: 0, dur: 0.18 },
      { freq: 660, start: 0.22, dur: 0.18 },
      { freq: 880, start: 0.48, dur: 0.18 },
      { freq: 660, start: 0.7, dur: 0.18 },
      { freq: 1046, start: 1.02, dur: 0.28 },
    ];
    pattern.forEach((note) => {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "square";
      osc.frequency.value = note.freq;
      gain.gain.setValueAtTime(0.001, c.currentTime + note.start);
      gain.gain.exponentialRampToValueAtTime(0.18, c.currentTime + note.start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + note.start + note.dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(c.currentTime + note.start);
      osc.stop(c.currentTime + note.start + note.dur + 0.02);
    });
  } catch {}
}

/** System notification when the tab is in the background (asks permission lazily). */
export function notify(title: string, body: string) {
  if (typeof Notification === "undefined") return;
  if (Notification.permission === "granted" && document.hidden) {
    try {
      new Notification(title, { body, icon: "/icon.svg" });
    } catch {}
  }
}

export function requestNotificationPermission() {
  if (typeof Notification !== "undefined" && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }
}
