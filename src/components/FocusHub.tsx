"use client";

import Link from "next/link";
import { Clapperboard, Smartphone } from "lucide-react";
import { tasksForDate, useStore } from "@/lib/client/store";
import { focusMinutes } from "@/lib/client/progress";
import {
  CATEGORY_LABELS,
  fmtMinutes,
  focusScore,
  hasWellbeingData,
  lastDays,
  minutesByCategory,
  PLATFORM_COLORS,
  reelsByPlatform,
  reelScore,
  reelsOn,
  screenMinutesByDay,
  screenMinutesOn,
  topApps,
} from "@/lib/client/wellbeing";
import { fmtDateShort } from "@/lib/shared/logic";
import { REEL_PLATFORM_LABELS } from "@/lib/shared/types";

/**
 * Focus hub: everything the phone measures (screen time, Reel Score, guard) next to focus and
 * tasks. Part of the Stats page; [days] is the period being shown there (oldest first).
 */
export default function FocusHub({ days: statsDays, periodLabel: statsLabel }: { days: string[]; periodLabel: string }) {
  const { data, today } = useStore();
  // The hub is about trends: with Stats on "Today" it shows the last 7 days (same as the app).
  const days = statsDays.length > 1 ? statsDays : lastDays(today, 7);
  const periodLabel = statsDays.length > 1 ? statsLabel : "Last 7 days";
  const daySet = new Set(days);
  const wb = data.wellbeing;
  const guard = data.user.settings.guard;
  const hasData = hasWellbeingData(data);

  const todayTasks = tasksForDate(data.tasks, today);
  const score = focusScore({
    focusMinutes: focusMinutes(data, new Set([today])),
    tasksDone: todayTasks.filter((t) => t.completed).length,
    tasksTotal: todayTasks.length,
    screenMinutes: screenMinutesOn(wb.screenTime, today),
    reels: reelsOn(wb.reels, today).watched,
  });
  const reel = reelScore(wb.reels, today, guard);
  const screenByDay = screenMinutesByDay(wb.screenTime, days);
  const maxScreen = Math.max(60, ...screenByDay);
  const reelsByDay = days.map((d) => reelsOn(wb.reels, d).watched);
  const maxReels = Math.max(10, ...reelsByDay);
  const apps = topApps(wb.screenTime, daySet);
  const maxApp = Math.max(1, ...apps.map((a) => a.minutes));
  const categories = minutesByCategory(wb.screenTime, daySet);
  const totalCat = categories.reduce((s, [, m]) => s + m, 0);
  const platforms = reelsByPlatform(wb.reels, daySet);
  const periodScreen = screenByDay.reduce((s, m) => s + m, 0);
  const periodReels = reelsByDay.reduce((s, m) => s + m, 0);
  const periodBlocked = days.reduce((s, d) => s + reelsOn(wb.reels, d).blocked, 0);
  const dense = days.length > 10;
  const showBars = days.length > 1;

  if (!hasData) {
    return (
      <section className="card notice">
        <Smartphone />
        <div>
          <strong>Focus hub: no phone data yet</strong>
          <span>Turn on Focus Guard and Usage access in the Android app to see screen time and Reel Score here.</span>
        </div>
      </section>
    );
  }

  return (
    <>
      <div className="section-head hub-head">
        <h2>Focus hub</h2>
        <span className="muted">
          {periodLabel.toLowerCase()} · focus score today {score} · {fmtMinutes(screenMinutesOn(wb.screenTime, today))} screen
          time today
        </span>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <h3>
              <Clapperboard /> Reel Score
            </h3>
            <span className="muted small">
              {periodReels} watched · {periodBlocked} blocked
            </span>
          </div>
          <div className="reel-score">
            <div className={`reel-ring ${reel.over ? "over" : ""}`} style={{ "--pct": `${reel.budget ? reel.pct : 0}%` } as React.CSSProperties}>
              <strong>{reel.left !== null ? reel.left : reel.watched}</strong>
              <span>{reel.left !== null ? "left today" : "today"}</span>
            </div>
            <div className="reel-copy">
              {reel.budget > 0 ? (
                <p>
                  Your daily budget is <strong>{reel.budget}</strong> short videos. You have watched{" "}
                  <strong>{reel.watched}</strong>; the counter updates from your phone every few minutes.
                  {reel.over && " Budget used up: reels are closed for the rest of the day."}
                </p>
              ) : (
                <p>
                  No daily budget set. Set one in <Link href="/settings#guard">Focus Guard</Link> and this becomes a
                  countdown that closes Reels, Shorts and Spotlight when it reaches zero.
                </p>
              )}
              {platforms.length > 0 && (
                <ul className="platform-list">
                  {platforms.map((p) => (
                    <li key={p.platform}>
                      <i style={{ background: PLATFORM_COLORS[p.platform] }} />
                      <span>{REEL_PLATFORM_LABELS[p.platform]}</span>
                      <em>
                        {p.watched} watched{p.blocked ? ` · ${p.blocked} blocked` : ""}
                        {p.minutes ? ` · ${fmtMinutes(p.minutes)}` : ""}
                      </em>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          {showBars && (
            <div className={`bars ${dense ? "dense" : ""}`} style={{ height: 120 }}>
              {days.map((ds, i) => (
                <div className="bar-col" key={ds} title={`${fmtDateShort(ds)}: ${reelsByDay[i]} short videos`}>
                  <div className="bar-v">
                    <i className={reel.budget > 0 && reelsByDay[i] >= reel.budget ? "low" : "reels"} style={{ height: `${(reelsByDay[i] / maxReels) * 100}%` }} />
                  </div>
                  <span>{dense ? new Date(ds + "T00:00:00").getDate() : fmtDay(ds)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h3>
              <Smartphone /> Screen time
            </h3>
            <span className="muted small">{fmtMinutes(Math.round(periodScreen / Math.max(1, days.length)))} per day</span>
          </div>
          {showBars && (
            <div className={`bars ${dense ? "dense" : ""}`}>
              {days.map((ds, i) => (
                <div className="bar-col" key={ds} title={`${fmtDateShort(ds)}: ${fmtMinutes(screenByDay[i])}`}>
                  <div className="bar-v">
                    <i className="screen" style={{ height: `${(screenByDay[i] / maxScreen) * 100}%` }} />
                  </div>
                  <span>{dense ? new Date(ds + "T00:00:00").getDate() : fmtDay(ds)}</span>
                </div>
              ))}
            </div>
          )}
          {categories.length > 0 && (
            <div className="cat-strip" title="By category">
              {categories.map(([c, m]) => (
                <i key={c} className={`cat-${c}`} style={{ flex: m }} title={`${CATEGORY_LABELS[c]}: ${fmtMinutes(m)}`} />
              ))}
            </div>
          )}
          {categories.length > 0 && (
            <div className="cat-legend">
              {categories.slice(0, 5).map(([c, m]) => (
                <span key={c}>
                  <i className={`cat-${c}`} /> {CATEGORY_LABELS[c]} · {totalCat ? Math.round((m / totalCat) * 100) : 0}%
                </span>
              ))}
            </div>
          )}
          {!showBars && categories.length === 0 && <p className="muted small">Nothing reported for this period.</p>}
        </section>
      </div>

      <div>
        <section className="card">
          <div className="card-head">
            <h3>Most used apps</h3>
          </div>
          {apps.length === 0 ? (
            <p className="muted small">Nothing reported for this period.</p>
          ) : (
            <div className="breakdown">
              {apps.map((a) => (
                <div className="breakdown-row" key={a.packageName}>
                  <span className={`dot cat-${a.category}`} />
                  <div>
                    <strong>{a.label}</strong>
                    <div className="bar bar-sm">
                      <i style={{ width: `${(a.minutes / maxApp) * 100}%` }} className={`cat-${a.category}`} />
                    </div>
                  </div>
                  <em>
                    {fmtMinutes(a.minutes)}
                    {a.opens ? ` · ${a.opens} opens` : ""}
                  </em>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function fmtDay(ds: string) {
  return new Date(ds + "T00:00:00").toLocaleDateString("en-US", { weekday: "short" });
}
