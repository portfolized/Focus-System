"use client";

import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { goalTasks, type GoalTasks } from "@/lib/client/goals";
import type { GoalDTO } from "@/lib/shared/types";

/** Every goal as a row: colour, title, how much is done. */
export default function GoalsPage() {
  const { data, createGoal } = useStore();
  const standalone = goalTasks(data.tasks, null);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Goals</h1>
        <button className="btn btn-primary" onClick={createGoal}>
          <Plus aria-hidden="true" /> New goal
        </button>
      </div>

      {data.goals.length === 0 && standalone.total === 0 ? (
        <p className="muted list-empty">No goals yet. Create one, then add the tasks that move it forward.</p>
      ) : (
        <ul className="rows goal-rows">
          {data.goals.map((g) => (
            <GoalRow key={g.id} goal={g} tasks={goalTasks(data.tasks, g.id)} />
          ))}
          {standalone.total > 0 && <GoalRow goal={null} tasks={standalone} />}
        </ul>
      )}
    </div>
  );
}

function GoalRow({ goal, tasks }: { goal: GoalDTO | null; tasks: GoalTasks }) {
  const color = goal?.color ?? "var(--text-3)";
  const pct = tasks.total ? Math.round((tasks.done.length / tasks.total) * 100) : 0;
  return (
    <li>
      <Link href={`/goals/${goal?.id ?? "none"}`} className="goal-row" style={{ "--goal": color } as React.CSSProperties}>
        <span className="goal-dot" style={{ background: color }} aria-hidden="true" />
        <span className="goal-row-body">
          <span className="goal-row-line">
            <strong>{goal?.title ?? "No goal"}</strong>
            <span className="muted small">
              {tasks.done.length} of {tasks.total} done
            </span>
          </span>
          <span className="bar bar-xs goal-bar-progress" aria-hidden="true">
            <i style={{ width: `${pct}%` }} />
          </span>
        </span>
        <ChevronRight className="goal-chevron" aria-hidden="true" />
      </Link>
    </li>
  );
}
