"use client";

import { Suspense, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Coffee, Download, Gift, LogOut, Moon, Smartphone, Sofa, Sun, Trash2, Upload } from "lucide-react";
import FocusGuardCard from "@/components/FocusGuardCard";
import { CurrencySelect, useSetCurrency } from "@/components/finance/CurrencyPicker";
import GoogleCalendarCard from "@/components/GoogleCalendarCard";
import AiMemoryCard from "@/components/AiMemoryCard";
import { useTheme } from "@/lib/client/theme";
import { api, hardNavigate } from "@/lib/client/api";
import { useMounted } from "@/lib/client/clock";
import { markLegacyImported, readLegacyData } from "@/lib/client/legacy";
import { useDialogs } from "@/lib/client/dialogs";
import { useStore } from "@/lib/client/store";
import { useAmbient } from "@/lib/client/ambient";
import { PREF, usePref } from "@/lib/client/prefs";
import { useToast } from "@/lib/client/toast";
import type { BreakIdea, UserDTO } from "@/lib/shared/types";

export default function SettingsPage() {
  const { data, setUser, updateSettings, refresh } = useStore();
  const toast = useToast();
  const { confirm } = useDialogs();
  const { theme, toggle } = useTheme();
  const router = useRouter();
  const user = data.user;

  const [name, setName] = useState(user.name);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [legacyImported, setLegacyImported] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const mounted = useMounted();
  const hasLegacy = mounted && !legacyImported && !!readLegacyData(user.id);

  const saveProfile = async () => {
    try {
      const res = await api<{ user: UserDTO }>("/api/auth/me", { method: "PATCH", body: { name } });
      setUser(res.user);
      toast("Profile saved", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save", "error");
    }
  };

  const changePassword = async () => {
    if (newPassword.length < 8) return toast("New password must be at least 8 characters", "error");
    try {
      await api("/api/auth/me", { method: "PATCH", body: { currentPassword, newPassword } });
      setCurrentPassword("");
      setNewPassword("");
      toast("Password changed. Other devices were signed out.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not change password", "error");
    }
  };

  const importPayload = async (payload: unknown) => {
    try {
      const res = await api<{ imported: { tasks: number; goals: number } }>("/api/import", {
        method: "POST",
        body: payload,
      });
      await refresh();
      toast(`Imported ${res.imported.tasks} tasks`, "success");
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Import failed", "error");
      return false;
    }
  };

  const importFromBrowser = async () => {
    const legacy = readLegacyData(user.id);
    if (legacy && (await importPayload(legacy))) {
      markLegacyImported(user.id);
      setLegacyImported(true);
    }
  };

  const importFile = async (file: File) => {
    try {
      await importPayload(JSON.parse(await file.text()));
    } catch {
      toast("That file is not valid JSON", "error");
    }
  };

  // Exported in the original app's format, so it can be re-imported anywhere.
  const exportData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      tasks: data.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        goalId: t.goalId,
        description: t.description,
        completed: t.completed,
        createdAt: t.createdAt,
        dueDate: t.dueDate,
        startTime: t.startTime,
        endTime: t.endTime,
        eisenhower: t.eisenhower,
        eatTheFrog: t.isPriority,
        pomodoroCount: t.pomodoroCount,
        subtasks: t.subtasks.map((s) => ({ id: s.id, title: s.title, completed: s.completed })),
      })),
      goals: data.goals.map((g) => ({ id: g.id, title: g.title, color: g.color, icon: g.icon })),
      xp: user.xp,
      pomoLog: data.pomoLogs.map((l) => ({ date: l.date, sessions: l.sessions, taskId: l.taskId })),
      streaks: data.streakDays,
      pomoSettings: {
        work: user.settings.pomoWork,
        shortBreak: user.settings.pomoShortBreak,
        longBreak: user.settings.pomoLongBreak,
        longBreakInterval: user.settings.pomoLongInterval,
      },
      focusAudio: { youtubeUrl: user.settings.youtubeUrl, alarmEnabled: user.settings.alarmEnabled },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `focus-system-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const logout = async (everywhere: boolean) => {
    if (everywhere) {
      const ok = await confirm({
        title: "Sign out everywhere?",
        message: "This signs you out on this browser, the mobile app and every other device.",
        confirmLabel: "Sign out everywhere",
        danger: true,
      });
      if (!ok) return;
    }
    await api("/api/auth/logout", { method: "POST", body: { everywhere } }).catch(() => {});
    hardNavigate("/login");
  };

  const deleteAccount = async () => {
    if (!deletePassword) return toast("Enter your password to confirm", "error");
    const ok = await confirm({
      title: "Delete your account?",
      message: "All tasks, goals, focus history and XP will be permanently deleted. This cannot be undone.",
      confirmLabel: "Delete forever",
      danger: true,
    });
    if (!ok) return;
    try {
      await api("/api/auth/me", { method: "DELETE", body: { password: deletePassword } });
      hardNavigate("/register");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not delete account", "error");
    }
  };

  const back = () => {
    if (window.history.length > 1) router.back();
    else router.push("/");
  };

  return (
    <div className="page settings-page">
      <div className="page-top">
        <button type="button" className="text-link back-link" onClick={back}>
          ← Back
        </button>
        <h1>Settings</h1>
      </div>

      <section className="settings-group" aria-labelledby="set-account">
        <h2 className="section-title" id="set-account">
          Account
        </h2>
        <div className="settings-card">
          <h4>Profile</h4>
          <div className="field">
            <label>Name</label>
            <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label>Email</label>
            <input value={user.email} disabled />
          </div>
          <div className="field">
            <label>Time zone</label>
            <input value={user.timezone} disabled />
            <small>From your device. &quot;Today&quot; follows it.</small>
          </div>
          <div className="actions">
            <button className="btn btn-primary" onClick={saveProfile} disabled={!name.trim() || name === user.name}>
              Save profile
            </button>
          </div>
        </div>

        <div className="settings-card">
          <h4>Password</h4>
          <div className="field">
            <label>Current password</label>
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div className="field">
            <label>New password</label>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <small>At least 8 characters. Other devices will be signed out.</small>
          </div>
          <div className="actions">
            <button className="btn btn-primary" onClick={changePassword} disabled={!currentPassword || !newPassword}>
              Change password
            </button>
          </div>
        </div>

        <div className="settings-card">
          <h4>
            <Smartphone style={{ width: 13, height: 13, verticalAlign: "-2px" }} /> Mobile app
          </h4>
          <p>
            Sign in to the app with <strong>{user.email}</strong> to use the same tasks and goals.
          </p>
        </div>
      </section>

      <section className="settings-group" aria-labelledby="set-prefs">
        <h2 className="section-title" id="set-prefs">
          Preferences
        </h2>
        <div className="settings-card">
          <h4>Appearance</h4>
          <div className="toggle-row">
            <span>Theme</span>
            <div className="segmented segmented-sm">
              <button className={theme === "dark" ? "active" : ""} onClick={() => theme !== "dark" && toggle()}>
                <Moon /> Dark
              </button>
              <button className={theme === "light" ? "active" : ""} onClick={() => theme !== "light" && toggle()}>
                <Sun /> Light
              </button>
            </div>
          </div>
        </div>

        <CurrencyCard />

        <SoundsCard />

        <div className="settings-card">
          <h4>Reminders &amp; alarms</h4>
          <div className="toggle-row">
            <span>Alarm sound (focus & tasks)</span>
            <input
              type="checkbox"
              className="switch"
              checked={user.settings.alarmEnabled}
              onChange={(e) => updateSettings({ alarmEnabled: e.target.checked })}
            />
          </div>
          <div className="field">
            <label>Task start alarm (mobile app)</label>
            <select
              value={user.settings.reminderMinutes}
              onChange={(e) => updateSettings({ reminderMinutes: Number(e.target.value) })}
            >
              <option value={-1}>Off</option>
              <option value={0}>At start time</option>
              <option value={1}>1 minute before</option>
              <option value={5}>5 minutes before</option>
              <option value={10}>10 minutes before</option>
              <option value={15}>15 minutes before</option>
              <option value={30}>30 minutes before</option>
              <option value={60}>1 hour before</option>
            </select>
            <small>Rings on your phone at a task&apos;s start and end time.</small>
          </div>
        </div>

        <BreakRewardsCard />
      </section>

      <section className="settings-group" aria-labelledby="set-connections">
        <h2 className="section-title" id="set-connections">
          Connections
        </h2>

        {/* useSearchParams (the ?google= result) needs a Suspense boundary for static rendering. */}
        <Suspense fallback={<div className="settings-card" id="google"><h4>Google Calendar</h4></div>}>
          <GoogleCalendarCard />
        </Suspense>

        <FocusGuardCard />
      </section>

      <AiMemoryCard />

      <section className="settings-group" aria-labelledby="set-data">
        <h2 className="section-title" id="set-data">
          Data &amp; sign out
        </h2>
        <div className="settings-card">
          <h4>Your data</h4>
          <p>Export as JSON, or import from the original Focus System.</p>
          <div className="actions">
            <button className="btn btn-secondary" onClick={exportData}>
              <Download /> Export JSON
            </button>
            <button className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
              <Upload /> Import JSON
            </button>
            {hasLegacy && (
              <button className="btn btn-primary" onClick={importFromBrowser}>
                <Upload /> Import from this browser
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importFile(f);
              e.target.value = "";
            }}
          />
        </div>

        <div className="settings-card">
          <h4>Session</h4>
          <p>Signed in as {user.email}.</p>
          <div className="actions">
            <button className="btn btn-secondary" onClick={() => logout(false)}>
              <LogOut /> Sign out
            </button>
            <button className="btn btn-danger" onClick={() => logout(true)}>
              Sign out everywhere
            </button>
          </div>
        </div>

        <div className="settings-card danger">
          <h4>Delete account</h4>
          <p>Permanently deletes your account and all of its data.</p>
          <div className="field">
            <label>Password</label>
            <input
              type="password"
              autoComplete="current-password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
            />
          </div>
          <div className="actions">
            <button className="btn btn-danger" onClick={deleteAccount}>
              Delete account
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/** First user-visible character, keeping multi-codepoint emoji (flags, skin tones, ZWJ) whole. */
function firstGrapheme(text: string): string | undefined {
  if (!text) return undefined;
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    for (const { segment } of seg.segment(text)) return segment;
  }
  return [...text][0];
}

/** Your own break rewards, offered next to the built-in ideas when a focus session ends. */
function BreakRewardsCard() {
  const { data, updateSettings } = useStore();
  const settings = data.user.settings;
  const list = settings.customBreaks ?? [];
  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState("");
  const [length, setLength] = useState<BreakIdea["length"]>("short");
  const [saving, setSaving] = useState(false);

  const save = async (next: BreakIdea[]) => {
    setSaving(true);
    const ok = await updateSettings({ customBreaks: next });
    setSaving(false);
    return ok;
  };

  const add = async () => {
    if (!title.trim() || saving) return;
    const idea: BreakIdea = {
      id: Date.now().toString(36),
      title: title.trim(),
      emoji: firstGrapheme(emoji.trim()) ?? "🎁",
      length,
    };
    if (await save([...list, idea])) {
      setTitle("");
      setEmoji("");
    }
  };

  const group = (len: BreakIdea["length"], label: string, minutes: number) => {
    const items = list.filter((b) => b.length === len);
    return (
      <div className="field">
        <label>
          {label} · {minutes} min
        </label>
        {items.length === 0 ? (
          <small>None yet</small>
        ) : (
          <div className="break-list">
            {items.map((b) => (
              <div key={b.id} className="break-item">
                <span className="break-emoji">{b.emoji || "🎁"}</span>
                <span>{b.title}</span>
                <button
                  className="icon-btn icon-btn-xs danger"
                  title="Remove"
                  disabled={saving}
                  onClick={() => save(list.filter((x) => x.id !== b.id))}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="settings-card">
      <h4>
        <Gift style={{ width: 13, height: 13, verticalAlign: "-2px" }} /> Break rewards
      </h4>
      <p>Shown first when a break unlocks.</p>
      {group("short", "Quick treats (short break)", settings.pomoShortBreak)}
      {group("long", "Bigger treats (long break)", settings.pomoLongBreak)}
      <div className="field">
        <label>Add a reward</label>
        <div className="input-row">
          <input
            className="emoji-input"
            placeholder="🎁"
            maxLength={8}
            value={emoji}
            aria-label="Emoji"
            onChange={(e) => setEmoji(e.target.value)}
          />
          <input
            placeholder="e.g. Make a mango lassi"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
        </div>
      </div>
      <div className="actions">
        <div className="segmented segmented-sm">
          <button className={length === "short" ? "active" : ""} onClick={() => setLength("short")}>
            <Coffee /> Quick
          </button>
          <button className={length === "long" ? "active" : ""} onClick={() => setLength("long")}>
            <Sofa /> Bigger
          </button>
        </div>
        <button className="btn btn-primary" onClick={add} disabled={saving || !title.trim()}>
          Add reward
        </button>
      </div>
    </div>
  );
}

/** Device-only sound preferences (kept in this browser). */
function SoundsCard() {
  const [sfx, setSfx] = usePref<boolean>(PREF.sfx, true);
  const amb = useAmbient();
  return (
    <div className="settings-card">
      <h4>Sounds</h4>
      <label className="toggle-row">
        <span>Sound effects (finishing tasks, rewards)</span>
        <input type="checkbox" className="switch" checked={sfx} onChange={(e) => setSfx(e.target.checked)} />
      </label>
      <label className="toggle-row">
        <span>Pause sounds with timer</span>
        <input
          type="checkbox"
          className="switch"
          checked={amb.pauseWithTimer}
          onChange={(e) => amb.setPauseWithTimer(e.target.checked)}
        />
      </label>
      <p>Pick focus sounds on the Focus page under More, or in the focus room.</p>
    </div>
  );
}

/** The currency Finance uses (shared with the app). Amounts are not converted when it changes. */
function CurrencyCard() {
  const { data } = useStore();
  const setCurrency = useSetCurrency();
  const [busy, setBusy] = useState(false);
  const current = data.user.settings.currency || "USD";
  return (
    <div className="settings-card" id="currency">
      <h4>Currency</h4>
      <div className="field">
        <label htmlFor="currency-select">Currency for Finance</label>
        <CurrencySelect
          id="currency-select"
          value={current}
          disabled={busy}
          onChange={async (code) => {
            if (code === current) return;
            setBusy(true);
            await setCurrency(code);
            setBusy(false);
          }}
        />
        <small>Changing it doesn&apos;t convert amounts you already logged.</small>
      </div>
    </div>
  );
}
