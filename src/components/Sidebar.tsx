"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import BrandMark from "@/components/BrandMark";
import { useStore } from "@/lib/client/store";
import { useTimer } from "@/lib/client/timer";
import { fmtClock, focusModeLabel } from "@/lib/shared/logic";
import { NAV } from "./nav";

/** Logo, the five tabs, and a small running-timer indicator. */
export default function Sidebar() {
  const pathname = usePathname();
  const { data } = useStore();
  const { secondsLeft } = useTimer();

  return (
    <aside className="sidebar">
      <Link href="/" className="brand">
        <span className="brand-mark">
          <BrandMark />
        </span>
        <span>Focus System</span>
      </Link>

      <nav className="side-nav" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              className={`side-link ${active ? "active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <Icon />
              <span>{label}</span>
              {href === "/focus" && data.focus.running && <em className="side-live" aria-label="Timer running" />}
            </Link>
          );
        })}
      </nav>

      {data.focus.running && pathname !== "/focus" && (
        <Link
          href="/focus"
          className={`mini-timer ${data.focus.mode === "work" ? "" : "break"}`}
          aria-label={`${focusModeLabel(data.focus.mode)}, ${fmtClock(secondsLeft)} left`}
        >
          <i aria-hidden="true" />
          <span>{focusModeLabel(data.focus.mode)}</span>
          <strong>{fmtClock(secondsLeft)}</strong>
        </Link>
      )}
    </aside>
  );
}

/** Goal pages (/goals/…) keep "Goals" highlighted; the calendar belongs to Today. */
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
    <nav className="mobile-nav" aria-label="Main">
      {NAV.map(({ href, label, icon: Icon }) => {
        const live = href === "/focus" && running;
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            className={`${active ? "active" : ""} ${live ? "live" : ""}`}
            aria-current={active ? "page" : undefined}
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
