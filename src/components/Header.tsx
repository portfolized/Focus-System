"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CloudOff, Search, Settings } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { NowPlaying } from "./FocusSounds";

/** Slim top bar: task search (Today and Calendar), an offline notice, and the Settings gear. */
export default function Header() {
  const { ui, setUi, online } = useStore();
  const pathname = usePathname();
  const searchable = pathname === "/" || pathname === "/calendar";

  return (
    <header className={`topbar ${pathname === "/calendar" ? "topbar-wide" : ""}`}>
      {searchable && (
        <label className="search">
          <Search aria-hidden="true" />
          <input
            type="search"
            placeholder="Search"
            aria-label="Search tasks"
            title="Search tasks (Ctrl K)"
            id="search-input"
            value={ui.searchQuery}
            onChange={(e) => setUi({ searchQuery: e.target.value })}
          />
        </label>
      )}

      <div className="topbar-actions">
        <NowPlaying />
        {!online && (
          <span className="chip chip-offline" title="Changes may not be saved">
            <CloudOff /> Offline
          </span>
        )}
        <Link
          href="/settings"
          className={`icon-btn gear ${pathname === "/settings" ? "active" : ""}`}
          aria-label="Settings"
          title="Settings"
          aria-current={pathname === "/settings" ? "page" : undefined}
        >
          <Settings />
        </Link>
      </div>
    </header>
  );
}
