"use client";

import { useEffect, useState } from "react";
import { PartyPopper } from "lucide-react";
import { onCelebrate, type Celebration } from "@/lib/client/celebrate";
import { prefersReducedMotion } from "@/lib/client/prefs";
import { playCheer } from "@/lib/client/sound";

const COLORS = ["#10B981", "#34D399", "#6EE7B7", "#3B5BA9", "#93ABE6", "#FBBF24"];

/** A short confetti burst from the top centre plus a banner ("Day cleared", "Enjoy: …"). */
export default function Celebrations() {
  const [current, setCurrent] = useState<(Celebration & { id: number }) | null>(null);

  useEffect(
    () =>
      onCelebrate((c) => {
        playCheer();
        setCurrent({ ...c, id: Date.now() });
      }),
    [],
  );

  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => setCurrent(null), 3200);
    return () => clearTimeout(t);
  }, [current]);

  if (!current) return null;
  const burst = current.confetti !== false && !prefersReducedMotion();

  return (
    <div className="celebration" key={current.id} aria-live="polite">
      {burst && (
        <div className="burst" aria-hidden="true">
          {Array.from({ length: 28 }, (_, i) => {
            const angle = (i / 28) * Math.PI * 2;
            const dist = 90 + ((i * 37) % 70);
            return (
              <i
                key={i}
                style={
                  {
                    background: COLORS[i % COLORS.length],
                    "--dx": `${Math.cos(angle) * dist}px`,
                    "--dy": `${Math.sin(angle) * dist * 0.75 + 40}px`,
                    "--rot": `${(i * 47) % 360}deg`,
                    animationDelay: `${(i % 4) * 0.02}s`,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </div>
      )}
      {current.title && (
        <div className="celebration-card" role="status">
          <PartyPopper aria-hidden="true" />
          <div>
            <strong>{current.title}</strong>
            {current.sub && <span>{current.sub}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
