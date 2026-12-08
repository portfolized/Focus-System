"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import BrandMark from "@/components/BrandMark";
import { todayTasks, useStore } from "@/lib/client/store";
import { useTimer } from "@/lib/client/timer";
import { playerInfo } from "@/lib/client/progress";
import { fmtClock, focusModeLabel } from "@/lib/shared/logic";
import LevelRing from "./LevelRing";
import { NAV } from "./nav";

export default function Sidebar() {
  const pathname = usePathname();
  const { data, today, online } = useStore();
  const { secondsLeft } = useTimer();

  const open = todayTasks(data.tasks, today, null).filter((t) => !t.completed).length;
  const player = playerInfo(data.user.xp);
  const initials = data.user.name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <aside className="sidebar">
      <Link href="/" className="brand">
        <span className="brand-mark">
          <BrandMark />
        </span>
        <span>Focus System</span>
      </Link>

      <nav className="side-nav">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={`side-link ${isActive(pathname, href) ? "active" : ""}`}>
            <Icon />
            <span>{label}</span>
            {href === "/" && open > 0 && <em className="side-badge">{open}</em>}
            {href === "/focus" && data.focus.running && <em className="side-live" aria-label="Timer running" />}
          </Link>
        ))}
      </nav>

      {data.focus.running && pathname !== "/focus" && (
        <Link href="/focus" className={`mini-timer ${data.focus.mode === "work" ? "" : "break"}`}>
          <span>{focusModeLabel(data.focus.mode)}</span>
          <strong>{fmtClock(secondsLeft)}</strong>
        </Link>
      )}

      <Link href="/rewards" className="player-card" title="Your level and rewards">
        <LevelRing pct={player.pct} size={46} color="var(--accent)">
          {player.level}
        </LevelRing>
        <div>
          <strong>{player.rank.title}</strong>
          <span>Level {player.level}</span>
        </div>
      </Link>

      <div className="side-footer">
        <div className="side-user" title={online ? "Synced" : "Offline — changes may not be saved"}>
          <div className="avatar">{initials || "?"}</div>
          <div>
            <strong>{data.user.name}</strong>
            <span>
              <i className={`sync-dot ${online ? "" : "offline"}`} />
              {online ? "Synced" : "Offline"}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}

/** Goal detail pages (/goals/…) keep "Goals" highlighted; the calendar belongs to Today. */
function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/" || pathname === "/calendar";
  return pathname === href || pathname.startsWith(href + "/");
}

export function MobileNav() {
  const pathname = usePathname();
  const { data } = useStore();
  const { secondsLeft } = useTimer();
  const running = data.focus.running;
  return (
    <nav className="mobile-nav">
      {NAV.map(({ href, label, icon: Icon }) => {
        const live = href === "/focus" && running;
        return (
          <Link
            key={href}
            href={href}
            className={`${isActive(pathname, href) ? "active" : ""} ${live ? "live" : ""}`}
            aria-label={live ? `${label}, ${focusModeLabel(data.focus.mode)} ${fmtClock(secondsLeft)} left` : undefined}
          >
            <Icon />
            {live ? (
              <span className={`mobile-live ${data.focus.mode === "work" ? "" : "break"}`}>
                <i aria-hidden="true" />
                {fmtClock(secondsLeft)}
              </span>
            ) : (
              <span>{label}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
