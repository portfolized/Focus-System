"use client";

import { useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { useToast } from "@/lib/client/toast";
import {
  REEL_PLATFORM_LABELS,
  REEL_PLATFORMS,
  REEL_SURFACE_LABELS,
  type GuardConfig,
  type ReelPlatform,
} from "@/lib/shared/types";

const BUDGETS = [0, 10, 20, 30, 50, 75, 100, 150, 200];

/**
 * Settings card for Focus Guard. The rules live on the account, so they can be edited here;
 * the Android app enforces them (and is the only place where the list of apps to block can be
 * picked, because it needs the phone's installed apps).
 */
export default function FocusGuardCard() {
  const { data, updateSettings } = useStore();
  const toast = useToast();
  const guard = data.user.settings.guard;
  const [saving, setSaving] = useState(false);

  const save = async (patch: Partial<GuardConfig>) => {
    setSaving(true);
    const ok = await updateSettings({ guard: { ...guard, ...patch } });
    setSaving(false);
    if (ok && patch.enabled !== undefined) toast(patch.enabled ? "Focus Guard on" : "Focus Guard off", "info");
  };

  const setRule = (p: ReelPlatform, key: "blockReels" | "friendsOnly", value: boolean) => {
    const rule = { ...guard.reels[p], [key]: value };
    // Friends-only implies no reels surface either.
    if (key === "friendsOnly" && value) rule.blockReels = true;
    if (key === "blockReels" && !value) rule.friendsOnly = false;
    save({ reels: { ...guard.reels, [p]: rule } });
  };

  return (
    <div className="settings-card guard-card" id="guard">
      <h4>
        <ShieldCheck style={{ width: 13, height: 13, verticalAlign: "-2px" }} /> Focus Guard
      </h4>
      <p>Blocks apps and short videos on your Android phone.</p>

      <div className="toggle-row">
        <span>
          <strong>Focus Guard</strong>
          <small className="muted"> · master switch on the phone</small>
        </span>
        <input type="checkbox" className="switch" checked={guard.enabled} disabled={saving} onChange={(e) => save({ enabled: e.target.checked })} />
      </div>

      <div className="field">
        <label>Apps closed during focus sessions</label>
        <div className="toggle-row">
          <span>Block these apps while the timer runs</span>
          <input type="checkbox" className="switch" checked={guard.blockDuringFocus} disabled={saving} onChange={(e) => save({ blockDuringFocus: e.target.checked })} />
        </div>
        <div className="toggle-row">
          <span>
            Block these apps all day
            <small className="muted"> · even without a focus session</small>
          </span>
          <input type="checkbox" className="switch" checked={guard.blockAllDay} disabled={saving} onChange={(e) => save({ blockAllDay: e.target.checked })} />
        </div>
        {guard.blockedApps.length === 0 ? (
          <small>Pick apps in the phone app; they show up here.</small>
        ) : (
          <div className="app-chips">
            {guard.blockedApps.map((a) => (
              <span className="app-chip" key={a.packageName} title={a.packageName}>
                {a.label || a.packageName}
                <button
                  aria-label={`Stop blocking ${a.label || a.packageName}`}
                  disabled={saving}
                  onClick={() => save({ blockedApps: guard.blockedApps.filter((x) => x.packageName !== a.packageName) })}
                >
                  <X />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="field">
        <label>Short videos &amp; feeds</label>
        <table className="rules-table">
          <thead>
            <tr>
              <th>Platform</th>
              <th>Hide short videos</th>
              <th>Friends only</th>
            </tr>
          </thead>
          <tbody>
            {REEL_PLATFORMS.map((p) => (
              <tr key={p}>
                <td>
                  <strong>{REEL_PLATFORM_LABELS[p]}</strong>
                  <small className="muted"> {REEL_SURFACE_LABELS[p]}</small>
                </td>
                <td>
                  <input type="checkbox" className="switch" checked={guard.reels[p].blockReels} disabled={saving} onChange={(e) => setRule(p, "blockReels", e.target.checked)} />
                </td>
                <td>
                  <input type="checkbox" className="switch" checked={guard.reels[p].friendsOnly} disabled={saving} onChange={(e) => setRule(p, "friendsOnly", e.target.checked)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <small>Friends only also hides Explore, For You and Discover.</small>
        <div className="toggle-row">
          <span>Apply these rules only while a focus session runs</span>
          <input type="checkbox" className="switch" checked={guard.reelsOnlyDuringFocus} disabled={saving} onChange={(e) => save({ reelsOnlyDuringFocus: e.target.checked })} />
        </div>
      </div>

      <div className="field">
        <label>Daily reel budget (Reel Score)</label>
        <select value={guard.dailyReelBudget} disabled={saving} onChange={(e) => save({ dailyReelBudget: Number(e.target.value) })}>
          {BUDGETS.map((b) => (
            <option key={b} value={b}>
              {b === 0 ? "No limit — just count" : `${b} short videos a day`}
            </option>
          ))}
          {!BUDGETS.includes(guard.dailyReelBudget) && <option value={guard.dailyReelBudget}>{guard.dailyReelBudget} short videos a day</option>}
        </select>
        <small>Reels close when the budget runs out.</small>
      </div>

      <div className="toggle-row">
        <span>
          <strong>Strict mode</strong>
          <small className="muted"> · no loosening the guard during a session</small>
        </span>
        <input type="checkbox" className="switch" checked={guard.strictMode} disabled={saving} onChange={(e) => save({ strictMode: e.target.checked })} />
      </div>
    </div>
  );
}
