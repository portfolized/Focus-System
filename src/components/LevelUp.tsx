"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/client/store";
import { useEscape } from "@/lib/client/escape";
import { rankFor } from "@/lib/client/progress";
import LevelRing from "./LevelRing";

const CONFETTI = ["#10B981", "#34D399", "#3B5BA9", "#93ABE6", "#FACC15", "#F1F5F9"];

export default function LevelUp() {
  const { levelUp, dismissLevelUp } = useStore();
  useEscape(dismissLevelUp, levelUp !== null);

  useEffect(() => {
    if (levelUp === null) return;
    const t = setTimeout(dismissLevelUp, 6000);
    return () => clearTimeout(t);
  }, [levelUp, dismissLevelUp]);

  if (levelUp === null) return null;
  const rank = rankFor(levelUp);
  const newRank = rank.level === levelUp;

  return (
    <div className="levelup-overlay" onClick={dismissLevelUp} role="dialog" aria-modal="true" aria-label="Level up">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 36 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 37) % 100}%`,
              background: CONFETTI[i % CONFETTI.length],
              animationDelay: `${(i % 12) * 0.08}s`,
              animationDuration: `${2.2 + (i % 5) * 0.3}s`,
            }}
          />
        ))}
      </div>
      <div className="levelup-card" onClick={(e) => e.stopPropagation()}>
        <div className="eyebrow">Level up!</div>
        <LevelRing pct={100} size={120} stroke={8} color="var(--accent)">
          <b>{levelUp}</b>
        </LevelRing>
        <h2>You reached level {levelUp}</h2>
        <p>
          {newRank ? (
            <>
              New rank unlocked: <strong>{rank.title}</strong>
            </>
          ) : (
            <>
              Rank: <strong>{rank.title}</strong> — keep the momentum going.
            </>
          )}
        </p>
        <button className="btn btn-primary" onClick={dismissLevelUp} autoFocus>
          Keep going
        </button>
      </div>
    </div>
  );
}
