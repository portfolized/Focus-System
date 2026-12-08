"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CloudOff, Flame, Plus, Search } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { currentStreak } from "@/lib/client/progress";

/** Slim top bar: search (where it applies), streak, and an offline notice only when offline. */
export default function Header() {
  const { data, today, ui, setUi, online, openTaskEditor } = useStore();
  const pathname = usePathname();
  const streak = currentStreak(data, today);
  const searchable = pathname === "/" || pathname === "/calendar";

  return (
    <header className="topbar">
      {searchable && (
        <label className="search">
          <Search />
          <input
            type="text"
            placeholder="Search tasks"
            aria-label="Search tasks"
            id="search-input"
            value={ui.searchQuery}
            onChange={(e) => setUi({ searchQuery: e.target.value })}
          />
          <kbd>Ctrl K</kbd>
        </label>
      )}

      <div className="topbar-actions">
        {!online && (
          <span className="chip chip-offline" title="Changes may not be saved">
            <CloudOff /> Offline
          </span>
        )}
        <Link href="/rewards" className="chip chip-streak" title="Daily streak" aria-label={`${streak} day streak`}>
          <Flame /> {streak}
        </Link>
        <button className="icon-btn" onClick={() => openTaskEditor(null)} title="New task (Ctrl N)" aria-label="New task">
          <Plus />
        </button>
      </div>
    </header>
  );
}
