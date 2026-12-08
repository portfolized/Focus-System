"use client";

import { useRef, useState } from "react";
import { Ellipsis, Gift, Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/client/store";
import { useToast } from "@/lib/client/toast";
import { useEscape } from "@/lib/client/escape";
import { celebrate } from "@/lib/client/celebrate";
import { rewardBalance, rewardsOf } from "@/lib/client/progress";
import type { RewardItem } from "@/lib/shared/types";

const STARTERS: Omit<RewardItem, "id">[] = [
  { title: "One episode guilt-free", cost: 4 },
  { title: "Coffee treat", cost: 2 },
  { title: "Gaming hour", cost: 6 },
  { title: "Takeaway dinner", cost: 12 },
];

const newId = () => crypto.randomUUID().slice(0, 12);
const plural = (n: number) => `${n} session${n === 1 ? "" : "s"}`;

/** Personal rewards bought with finished focus sessions. */
export default function Rewards() {
  const { data, saveRewardItems, redeemReward } = useStore();
  const toast = useToast();
  const rewards = rewardsOf(data);
  const balance = rewardBalance(data);
  const [editing, setEditing] = useState<RewardItem | "new" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const save = async (items: RewardItem[]) => {
    if (items.length > 30) {
      toast("You can keep up to 30 rewards", "error");
      return false;
    }
    return saveRewardItems(items);
  };

  const upsert = async (item: RewardItem) => {
    const exists = rewards.items.some((r) => r.id === item.id);
    const items = exists ? rewards.items.map((r) => (r.id === item.id ? item : r)) : [...rewards.items, item];
    if (await save(items)) {
      setEditing(null);
      toast(exists ? "Reward updated" : "Reward added", "success");
    }
  };

  const remove = async (id: string) => {
    if (await save(rewards.items.filter((r) => r.id !== id))) toast("Reward removed", "info");
  };

  const redeem = async (item: RewardItem) => {
    if (busy) return;
    setBusy(item.id);
    const ok = await redeemReward(item.id);
    setBusy(null);
    if (ok) {
      toast(`Enjoy: ${item.title}`, "success");
      celebrate({ confetti: true }); // the toast carries the words
    }
  };

  return (
    <>
      <p className="rewards-balance">
        You have <strong>{balance}</strong> sessions to spend
      </p>

      {rewards.items.length > 0 ? (
        <ul className="rows reward-rows">
          {rewards.items.map((r) =>
            editing !== "new" && editing?.id === r.id ? (
              <li key={r.id} className="reward-edit-row">
                <RewardForm initial={r} onSave={upsert} onCancel={() => setEditing(null)} />
              </li>
            ) : (
              <RewardRow
                key={r.id}
                item={r}
                balance={balance}
                busy={busy === r.id}
                onRedeem={() => redeem(r)}
                onEdit={() => setEditing(r)}
                onDelete={() => remove(r.id)}
              />
            ),
          )}
        </ul>
      ) : (
        <div className="starter-rewards">
          <p className="muted small">Pick a treat to work towards. Every finished focus session counts.</p>
          <div className="chip-row">
            {STARTERS.map((s) => (
              <button
                key={s.title}
                type="button"
                className="chip-btn"
                onClick={() => upsert({ id: newId(), ...s })}
              >
                <Plus aria-hidden="true" /> {s.title} · {s.cost}
              </button>
            ))}
          </div>
        </div>
      )}

      {editing === "new" ? (
        <RewardForm onSave={upsert} onCancel={() => setEditing(null)} />
      ) : (
        <button type="button" className="text-btn add-reward" onClick={() => setEditing("new")}>
          <Plus aria-hidden="true" /> Add reward
        </button>
      )}

      {rewards.history.length > 0 && (
        <div className="sub-block recent-rewards">
          <h3 className="sub-title">Recently redeemed</h3>
          <ul className="rows">
            {rewards.history.slice(0, 5).map((h, i) => (
              <li key={`${h.at}-${i}`}>
                <Gift className="row-icon" aria-hidden="true" />
                <span className="row-title">{h.title}</span>
                <span className="row-end">
                  {plural(h.cost)} · {new Date(h.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function RewardRow({
  item,
  balance,
  busy,
  onRedeem,
  onEdit,
  onDelete,
}: {
  item: RewardItem;
  balance: number;
  busy: boolean;
  onRedeem: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEscape(() => setMenu(false), menu);
  const affordable = balance >= item.cost;
  const pct = Math.min(100, Math.round((balance / item.cost) * 100));
  return (
    <li className={`reward-row ${affordable ? "ready" : ""}`}>
      <div className="reward-main">
        <div className="reward-line">
          <span className="row-title">{item.title}</span>
          <span className="row-end">{plural(item.cost)}</span>
        </div>
        <div
          className="bar bar-xs"
          role="progressbar"
          aria-label={`Progress towards ${item.title}`}
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="reward-actions">
        {affordable ? (
          <button type="button" className="btn btn-sm btn-accent" onClick={onRedeem} disabled={busy}>
            Redeem
          </button>
        ) : (
          <span className="reward-left">{item.cost - balance} to go</span>
        )}
        <div
          className={`task-menu ${menu ? "open" : ""}`}
          ref={ref}
          onBlur={(e) => {
            if (!ref.current?.contains(e.relatedTarget as Node | null)) setMenu(false);
          }}
        >
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            onClick={() => setMenu((m) => !m)}
            aria-label={`More actions for ${item.title}`}
            aria-haspopup="menu"
            aria-expanded={menu}
          >
            <Ellipsis />
          </button>
          {menu && (
            <div className="menu" role="menu">
              <button
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  onEdit();
                }}
              >
                <Pencil /> Edit
              </button>
              <button
                role="menuitem"
                className="danger-text"
                onClick={() => {
                  setMenu(false);
                  onDelete();
                }}
              >
                <Trash2 /> Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

function RewardForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: RewardItem;
  onSave: (r: RewardItem) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [cost, setCost] = useState(initial?.cost ?? 4);
  useEscape(onCancel);
  const submit = () => {
    const t = title.trim();
    if (!t) return;
    onSave({ id: initial?.id ?? newId(), title: t.slice(0, 80), cost });
  };
  return (
    <div className="reward-form">
      <input
        type="text"
        autoFocus
        placeholder="Reward, e.g. Movie night"
        aria-label="Reward"
        value={title}
        maxLength={80}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
      />
      <div className="stepper" role="group" aria-label="Cost in sessions">
        <button type="button" onClick={() => setCost((c) => Math.max(1, c - 1))} aria-label="Fewer sessions" disabled={cost <= 1}>
          <Minus />
        </button>
        <span>
          <strong>{cost}</strong> {cost === 1 ? "session" : "sessions"}
        </span>
        <button type="button" onClick={() => setCost((c) => Math.min(50, c + 1))} aria-label="More sessions" disabled={cost >= 50}>
          <Plus />
        </button>
      </div>
      <div className="reward-form-actions">
        <button type="button" className="btn btn-sm btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn btn-sm btn-primary" onClick={submit} disabled={!title.trim()}>
          {initial ? "Save" : "Add reward"}
        </button>
      </div>
    </div>
  );
}
