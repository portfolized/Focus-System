"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  AudioLines,
  AudioWaveform,
  Brain,
  CloudLightning,
  CloudRain,
  Flame,
  Headphones,
  Music,
  Radio,
  Sparkles,
  Trees,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { useStore } from "../store";
import { PREF, usePref } from "../prefs";
import { youtubeId } from "@/lib/shared/logic";
import type { AmbientEngine, SoundId } from "./engine";

export type { SoundId };

export interface SoundDef {
  id: SoundId;
  label: string;
  group: "Nature" | "Noise" | "Music";
  icon: LucideIcon;
  note?: string;
}

export const SOUNDS: SoundDef[] = [
  { id: "rain", label: "Rain", group: "Nature", icon: CloudRain },
  { id: "thunder", label: "Thunderstorm", group: "Nature", icon: CloudLightning },
  { id: "ocean", label: "Ocean waves", group: "Nature", icon: Waves },
  { id: "forest", label: "Forest wind", group: "Nature", icon: Trees },
  { id: "fire", label: "Fireplace", group: "Nature", icon: Flame },
  { id: "white", label: "White noise", group: "Noise", icon: AudioLines },
  { id: "pink", label: "Pink noise", group: "Noise", icon: AudioWaveform },
  { id: "brown", label: "Brown noise", group: "Noise", icon: Activity },
  { id: "lofi", label: "Lo-fi beats", group: "Music", icon: Headphones },
  { id: "pads", label: "Ambient pads", group: "Music", icon: Sparkles },
  { id: "binaural", label: "Deep focus", group: "Music", icon: Brain, note: "Best with headphones" },
];

/** Long-running focus streams (IDs checked with YouTube's oEmbed endpoint). Played inside the site. */
export const RADIOS: { id: string; label: string }[] = [
  { id: "jfKfPfyJRdk", label: "Lofi hip hop radio" },
  { id: "4xDzrJKXOOY", label: "Synthwave radio" },
  { id: "HuFYqnbVbzY", label: "Jazz lofi radio" },
  { id: "5yx6BWlEVcY", label: "Chillhop radio" },
  { id: "Dx5qFachd3A", label: "Jazz piano radio" },
];

export const RADIO_ICON = Radio;
export const MY_MUSIC_ICON = Music;

/** Mix keys: a generated SoundId, "radio:<videoId>" or "radio:mine" (the saved YouTube link). */
export type MixKey = SoundId | `radio:${string}`;

interface SoundPrefs {
  mix: Partial<Record<MixKey, number>>;
  master: number;
  pauseWithTimer: boolean;
}
const DEFAULT_PREFS: SoundPrefs = { mix: {}, master: 0.7, pauseWithTimer: true };

interface AmbientValue {
  mix: Partial<Record<MixKey, number>>;
  master: number;
  pauseWithTimer: boolean;
  /** The user wants sound on. */
  on: boolean;
  /** Sound is actually audible right now (on, and not held by a paused timer). */
  audible: boolean;
  heldByTimer: boolean;
  toggle: (key: MixKey) => void;
  /** Only this sound (the quick picker): replaces the mix. null = Off. */
  solo: (key: MixKey | null) => void;
  setVolume: (key: MixKey, v: number) => void;
  setMaster: (v: number) => void;
  setPauseWithTimer: (v: boolean) => void;
  play: () => void;
  stop: () => void;
  /** Label for "now playing" ("Rain + Lo-fi beats"). */
  label: string;
  /** Video id of the radio in the mix, if any. */
  radioVideo: string | null;
  radioLabel: string;
}

const AmbientContext = createContext<AmbientValue | null>(null);

export function useAmbient() {
  const v = useContext(AmbientContext);
  if (!v) throw new Error("useAmbient must be used inside <AmbientProvider>");
  return v;
}

const isRadio = (k: string): k is `radio:${string}` => k.startsWith("radio:");

export function labelFor(key: MixKey) {
  if (key === "radio:mine") return "My music";
  if (isRadio(key)) return RADIOS.find((r) => `radio:${r.id}` === key)?.label ?? "Radio";
  return SOUNDS.find((s) => s.id === key)?.label ?? key;
}

/**
 * Keeps the sound engine above the routes, so sounds continue while you move between pages.
 * Sounds follow the focus timer when "Pause sounds with timer" is on: they pause when a focus
 * session pauses or ends, and start again when it (re)starts.
 */
export function AmbientProvider({ children }: { children: ReactNode }) {
  const { data } = useStore();
  const [prefs, setPrefs] = usePref<SoundPrefs>(PREF.sounds, DEFAULT_PREFS);
  const mix = useMemo(() => prefs.mix ?? {}, [prefs.mix]);
  const master = prefs.master ?? 0.7;
  const pauseWithTimer = prefs.pauseWithTimer !== false;
  const [on, setOn] = useState(false);
  const [heldByTimer, setHeldByTimer] = useState(false);
  const engine = useRef<AmbientEngine | null>(null);
  const latest = useRef(prefs);
  useEffect(() => {
    latest.current = prefs;
  });

  const update = useCallback(
    (fn: (p: SoundPrefs) => SoundPrefs) => setPrefs(fn({ ...DEFAULT_PREFS, ...latest.current })),
    [setPrefs],
  );

  const myVideo = youtubeId(data.user.settings.youtubeUrl);
  const radioKey = (Object.keys(mix) as MixKey[]).find(isRadio) ?? null;
  const radioVideo = radioKey ? (radioKey === "radio:mine" ? myVideo || null : radioKey.slice(6)) : null;
  const audible = on && !heldByTimer;

  // Drive the Web Audio engine from state.
  useEffect(() => {
    const gen = (Object.keys(mix) as MixKey[]).filter((k) => !isRadio(k)) as SoundId[];
    if (!audible) {
      // Freeze (not stop), so a resumed session continues the same sound seamlessly.
      engine.current?.suspend();
      return;
    }
    if (!gen.length) {
      engine.current?.stopAll();
      return;
    }
    let cancelled = false;
    (async () => {
      if (!engine.current) {
        const { AmbientEngine } = await import("./engine");
        if (cancelled) return;
        engine.current ??= new AmbientEngine();
      }
      const e = engine.current;
      e.resume();
      e.setMaster(master);
      for (const id of e.playing()) if (!gen.includes(id)) e.stop(id);
      for (const id of gen) e.start(id, mix[id] ?? 0.6);
    })();
    return () => {
      cancelled = true;
    };
  }, [audible, mix, master]);

  // Follow the focus timer (work sessions only): adjust state while rendering when it flips.
  const working = data.focus.running && data.focus.mode === "work";
  const [wasWorking, setWasWorking] = useState(working);
  if (wasWorking !== working) {
    setWasWorking(working);
    if (pauseWithTimer) {
      if (!working) {
        if (on) setHeldByTimer(true);
      } else {
        setHeldByTimer(false);
        if (Object.keys(mix).length > 0) setOn(true);
      }
    }
  }

  const toggle = useCallback(
    (key: MixKey) => {
      update((p) => {
        const next = { ...p.mix };
        if (next[key] !== undefined && on) delete next[key];
        else {
          if (isRadio(key)) for (const k of Object.keys(next)) if (isRadio(k)) delete next[k as MixKey];
          next[key] = next[key] ?? 0.6;
        }
        return { ...p, mix: next };
      });
      setOn(true);
      setHeldByTimer(false);
    },
    [update, on],
  );

  const solo = useCallback(
    (key: MixKey | null) => {
      if (key === null) {
        update((p) => ({ ...p, mix: {} }));
        setOn(false);
        return;
      }
      update((p) => ({ ...p, mix: { [key]: p.mix[key] ?? 0.6 } }));
      setOn(true);
      setHeldByTimer(false);
    },
    [update],
  );

  const value = useMemo<AmbientValue>(() => {
    const keys = Object.keys(mix) as MixKey[];
    const label = keys.map(labelFor).join(" + ");
    return {
      mix,
      master,
      pauseWithTimer,
      on,
      audible,
      heldByTimer,
      toggle,
      solo,
      setVolume: (key, v) => {
        update((p) => ({ ...p, mix: { ...p.mix, [key]: v } }));
        if (!isRadio(key)) engine.current?.setVolume(key, v);
      },
      setMaster: (v) => {
        update((p) => ({ ...p, master: v }));
        engine.current?.setMaster(v);
      },
      setPauseWithTimer: (v) => update((p) => ({ ...p, pauseWithTimer: v })),
      play: () => {
        setOn(true);
        setHeldByTimer(false);
      },
      stop: () => {
        setOn(false);
        setHeldByTimer(false);
      },
      label,
      radioVideo,
      radioLabel: radioKey ? labelFor(radioKey) : "",
    };
  }, [mix, master, pauseWithTimer, on, audible, heldByTimer, toggle, solo, update, radioVideo, radioKey]);

  return (
    <AmbientContext.Provider value={value}>
      {children}
      <RadioDock />
    </AmbientContext.Provider>
  );
}

/**
 * The YouTube player for "Radio" and "My music". It lives above the routes so it keeps playing
 * between pages; YouTube needs a visible player, so it is a small card in the corner.
 */
function RadioDock() {
  const { radioVideo, radioLabel, audible, mix, master, toggle } = useAmbient();
  const frame = useRef<HTMLIFrameElement>(null);
  const key = (Object.keys(mix) as MixKey[]).find(isRadio);
  const volume = key ? (mix[key] ?? 0.6) : 0.6;

  const post = useCallback(() => {
    const v = Math.round(volume * master * 100);
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "setVolume", args: [v] }), "*");
  }, [volume, master]);
  useEffect(post, [post]);

  if (!radioVideo || !audible || !key) return null;
  const src = `https://www.youtube.com/embed/${radioVideo}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&loop=1&playlist=${radioVideo}`;
  return (
    <div className="radio-dock" role="region" aria-label="Radio player">
      <div className="radio-dock-head">
        <span>{radioLabel}</span>
        <button type="button" className="icon-btn icon-btn-xs" onClick={() => toggle(key)} aria-label="Stop radio">
          ×
        </button>
      </div>
      <iframe
        ref={frame}
        key={src}
        title={radioLabel}
        src={src}
        allow="autoplay; encrypted-media"
        onLoad={() => setTimeout(post, 800)}
      />
    </div>
  );
}
