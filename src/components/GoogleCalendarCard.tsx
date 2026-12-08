"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Download, RefreshCw, Unplug } from "lucide-react";
import { api } from "@/lib/client/api";
import { useMounted } from "@/lib/client/clock";
import { useDialogs } from "@/lib/client/dialogs";
import { useStore } from "@/lib/client/store";
import { useToast } from "@/lib/client/toast";
import type { GoogleStatusDTO } from "@/lib/shared/types";

const CONNECTED_MESSAGE = "Google Calendar connected. Your dated tasks now appear in your calendar.";
const RESULT_MESSAGES: Record<string, [string, "success" | "error" | "info"]> = {
  denied: ["Google access was not granted.", "error"],
  expired: ["The Google sign-in link expired. Please try again.", "error"],
  mismatch: ["That Google sign-in was started from a different account.", "error"],
  failed: ["Could not connect Google Calendar. Please try again.", "error"],
};

/** Settings card: connect / disconnect Google Calendar, sync now, import upcoming events. */
export default function GoogleCalendarCard() {
  const { data, setGoogle, refresh } = useStore();
  const toast = useToast();
  const { confirm } = useDialogs();
  const router = useRouter();
  const params = useSearchParams();
  const mounted = useMounted();
  const g = data.google;
  const [busy, setBusy] = useState<string | null>(null);

  // Back from Google: the callback hands over a short-lived ticket; only the signed-in user who
  // started the flow can redeem it (the server checks). Then clean the address bar.
  useEffect(() => {
    const result = params.get("google");
    if (!result) return;
    const ticket = params.get("ticket");
    router.replace("/settings#google");
    if (result === "pending" && ticket) {
      api<{ google: GoogleStatusDTO }>("/api/integrations/google/complete", { method: "POST", body: { ticket } })
        .then((res) => {
          setGoogle(res.google);
          toast(CONNECTED_MESSAGE, "success");
          refresh();
        })
        .catch((e: unknown) => toast(e instanceof Error ? e.message : RESULT_MESSAGES.failed[0], "error"));
      return;
    }
    const msg = RESULT_MESSAGES[result];
    if (msg) toast(msg[0], msg[1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong", "error");
    } finally {
      setBusy(null);
    }
  };

  const connect = () =>
    run("connect", async () => {
      const { url } = await api<{ url: string }>("/api/integrations/google/url", { method: "POST", body: { client: "web" } });
      window.location.assign(url);
    });

  const disconnect = async () => {
    const ok = await confirm({
      title: "Disconnect Google Calendar?",
      message: "Events already in your calendar stay there, but tasks will no longer be synced.",
      confirmLabel: "Disconnect",
      danger: true,
    });
    if (!ok) return;
    run("disconnect", async () => {
      const res = await api<{ google: GoogleStatusDTO }>("/api/integrations/google", { method: "DELETE" });
      setGoogle(res.google);
      toast("Google Calendar disconnected", "info");
    });
  };

  const toggleSync = (syncEnabled: boolean) =>
    run("toggle", async () => {
      const res = await api<{ google: GoogleStatusDTO }>("/api/integrations/google", { method: "PATCH", body: { syncEnabled } });
      setGoogle(res.google);
    });

  const syncNow = () =>
    run("sync", async () => {
      const res = await api<{ synced: number; failed: number; google: GoogleStatusDTO }>("/api/integrations/google/sync", { method: "POST" });
      setGoogle(res.google);
      toast(res.failed ? `Synced ${res.synced} tasks, ${res.failed} failed` : `Synced ${res.synced} tasks to Google Calendar`, res.failed ? "error" : "success");
      refresh();
    });

  const importEvents = () =>
    run("import", async () => {
      const res = await api<{ imported: number; google: GoogleStatusDTO }>("/api/integrations/google/import", { method: "POST", body: { days: 7 } });
      setGoogle(res.google);
      toast(res.imported ? `Imported ${res.imported} events as tasks` : "No new events in the next 7 days", res.imported ? "success" : "info");
      refresh();
    });

  return (
    <div className="settings-card" id="google">
      <h4>
        <CalendarDays style={{ width: 13, height: 13, verticalAlign: "-2px" }} /> Google Calendar
      </h4>
      {!g.available ? (
        <p>Google Calendar sync is not available yet.</p>
      ) : !g.connected ? (
        <>
          <p>Show dated tasks as calendar events, and import events as tasks.</p>
          <div className="actions">
            <button className="btn btn-primary" onClick={connect} disabled={busy !== null}>
              <CalendarDays /> Connect Google Calendar
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Connected as <strong>{g.email || "your Google account"}</strong>.
            {mounted && g.lastSyncAt ? ` Last full sync ${new Date(g.lastSyncAt).toLocaleString("en-US")}.` : ""}
          </p>
          <div className="toggle-row">
            <span>Sync tasks to the calendar automatically</span>
            <input type="checkbox" className="switch" checked={g.syncEnabled} disabled={busy !== null} onChange={(e) => toggleSync(e.target.checked)} />
          </div>
          <div className="actions">
            <button className="btn btn-secondary" onClick={syncNow} disabled={busy !== null}>
              <RefreshCw className={busy === "sync" ? "spin" : ""} /> Sync now
            </button>
            <button className="btn btn-secondary" onClick={importEvents} disabled={busy !== null}>
              <Download /> Import next 7 days
            </button>
            <button className="btn btn-ghost" onClick={disconnect} disabled={busy !== null}>
              <Unplug /> Disconnect
            </button>
          </div>
        </>
      )}
    </div>
  );
}
