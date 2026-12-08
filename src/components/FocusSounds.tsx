"use client";

import { useState } from "react";
import { ChevronDown, Volume2, X } from "lucide-react";
import {
  MY_MUSIC_ICON,
  RADIO_ICON,
  RADIOS,
  SOUNDS,
  useAmbient,
  type MixKey,
  type SoundDef,
} from "@/lib/client/ambient";
import { useStore } from "@/lib/client/store";
import { youtubeId } from "@/lib/shared/logic";

const GROUPS: SoundDef["group"][] = ["Nature", "Noise", "Music"];

/** "Focus sounds": every generated sound and radio stream, mixable, each with its own volume. */
export function FocusSoundsLibrary({ dark = false }: { dark?: boolean }) {
  const amb = useAmbient();
  const { data } = useStore();
  const hasMine = !!youtubeId(data.user.settings.youtubeUrl);
  const active = (k: MixKey) => amb.on && amb.mix[k] !== undefined;

  const tile = (key: MixKey, label: string, Icon: React.ComponentType, note?: string) => {
    const on = active(key);
    return (
      <div key={key} className={`sound-tile ${on ? "on" : ""}`}>
        <button type="button" className="sound-tile-btn" aria-pressed={on} onClick={() => amb.toggle(key)}>
          <span className="sound-icon">
            <Icon />
          </span>
          <span className="sound-text">
            <span>{label}</span>
            {note && <small>{note}</small>}
          </span>
        </button>
        {on && (
          <input
            type="range"
            className="range range-sm"
            min={0}
            max={1}
            step={0.01}
            value={amb.mix[key] ?? 0.6}
            aria-label={`${label} volume`}
            onChange={(e) => amb.setVolume(key, Number(e.target.value))}
          />
        )}
      </div>
    );
  };

  return (
    <div className={`sounds ${dark ? "sounds-dark" : ""}`}>
      <div className="sounds-bar">
        <Volume2 aria-hidden="true" />
        <input
          type="range"
          className="range"
          min={0}
          max={1}
          step={0.01}
          value={amb.master}
          aria-label="Volume"
          onChange={(e) => amb.setMaster(Number(e.target.value))}
        />
        <button type="button" className={`chip-btn ${!amb.on ? "on" : ""}`} onClick={() => amb.solo(null)}>
          Off
        </button>
      </div>
      {GROUPS.map((g) => (
        <div className="sound-group" key={g}>
          <div className="eyebrow">{g}</div>
          <div className="sound-grid">{SOUNDS.filter((s) => s.group === g).map((s) => tile(s.id, s.label, s.icon, s.note))}</div>
        </div>
      ))}
      <div className="sound-group">
        <div className="eyebrow">Radio</div>
        <div className="sound-grid">
          {RADIOS.map((r) => tile(`radio:${r.id}`, r.label, RADIO_ICON))}
          {hasMine && tile("radio:mine", "My music", MY_MUSIC_ICON)}
        </div>
      </div>
      <label className="toggle-row sounds-option">
        <span>
          Pause sounds with timer
          <small>Sounds pause when a focus session pauses or ends, and come back when it starts.</small>
        </span>
        <input
          type="checkbox"
          className="switch"
          checked={amb.pauseWithTimer}
          onChange={(e) => amb.setPauseWithTimer(e.target.checked)}
        />
      </label>
    </div>
  );
}

/** Compact picker for the focus room: Off · Rain · Brown noise · White noise (· My music), plus the full library. */
export function QuickSounds() {
  const amb = useAmbient();
  const { data } = useStore();
  const [all, setAll] = useState(false);
  const hasMine = !!youtubeId(data.user.settings.youtubeUrl);
  const keys = Object.keys(amb.mix) as MixKey[];
  const only = amb.on && keys.length === 1 ? keys[0] : null;
  const quick: [MixKey | null, string][] = [
    [null, "Off"],
    ["rain", "Rain"],
    ["brown", "Brown noise"],
    ["white", "White noise"],
    ...(hasMine ? ([["radio:mine", "My music"]] as [MixKey, string][]) : []),
  ];
  const custom = amb.on && keys.length > 0 && !quick.some(([k]) => k === only);

  return (
    <div className="quick-sounds">
      <div className="quick-sounds-row" role="group" aria-label="Focus sound">
        {quick.map(([k, label]) => {
          const on = k === null ? !amb.on || keys.length === 0 : only === k;
          return (
            <button key={label} type="button" className={`room-chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => amb.solo(k)}>
              {label}
            </button>
          );
        })}
        <button type="button" className={`room-chip ${custom || all ? "on" : ""}`} aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {custom ? amb.label : "All sounds"} <ChevronDown className={all ? "flip" : ""} aria-hidden="true" />
        </button>
      </div>
      {amb.on && keys.length > 0 && !all && (
        <label className="room-volume">
          <Volume2 aria-hidden="true" />
          <input
            type="range"
            className="range"
            min={0}
            max={1}
            step={0.01}
            value={amb.master}
            aria-label="Volume"
            onChange={(e) => amb.setMaster(Number(e.target.value))}
          />
        </label>
      )}
      {all && (
        <div className="room-library">
          <FocusSoundsLibrary dark />
        </div>
      )}
    </div>
  );
}

/** Small "now playing" chip for the header: what is playing, and a stop button. */
export function NowPlaying() {
  const amb = useAmbient();
  if (!amb.on || !amb.label) return null;
  return (
    <span className={`now-playing ${amb.audible ? "" : "held"}`} title={amb.heldByTimer ? "Paused with the timer" : amb.label}>
      <span className="eq" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="now-playing-label">{amb.heldByTimer ? `${amb.label} · paused` : amb.label}</span>
      <button type="button" onClick={amb.stop} aria-label="Stop sounds" title="Stop sounds">
        <X />
      </button>
    </span>
  );
}

