"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { REEL_PLATFORMS } from "@/lib/shared/types";

/** One-line Focus Guard status (rules are edited in Settings, enforced by the Android app). */
export default function FocusGuardSummary() {
  const { data } = useStore();
  const guard = data.user.settings.guard;
  const reelRules = REEL_PLATFORMS.filter((p) => guard.reels[p].blockReels || guard.reels[p].friendsOnly).length;
  const apps = guard.blockedApps.length;
  const parts = guard.enabled
    ? [
        `${apps} app${apps === 1 ? "" : "s"} blocked`,
        reelRules ? `${reelRules} reel rule${reelRules === 1 ? "" : "s"}` : null,
        guard.dailyReelBudget > 0 ? `${guard.dailyReelBudget} reels a day` : null,
      ].filter(Boolean)
    : [];

  return (
    <div className="guard-line" id="guard">
      <ShieldCheck />
      <span>
        Focus Guard {guard.enabled ? "on" : "off"}
        {parts.length > 0 && <span className="muted"> · {parts.join(" · ")}</span>}
      </span>
      <Link href="/settings#guard">Edit</Link>
    </div>
  );
}
