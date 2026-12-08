"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, ApiClientError } from "./api";
import { useNow } from "./clock";
import { useToast } from "./toast";
import { useDialogs } from "./dialogs";
import { playPop } from "./sound";
import { celebrate } from "./celebrate";
import { PREF, readPref, writePref } from "./prefs";
import { fmtDateShort, GOAL_COLORS, toDateStr } from "@/lib/shared/logic";
import type {
  BootstrapDTO,
  FocusDTO,
  GoalDTO,
  GoogleStatusDTO,
  RewardItem,
  TaskDTO,
  UserDTO,
  UserSettings,
  XpEvent,
} from "@/lib/shared/types";

export type AnalyticsPeriod = "day" | "week" | "month";
export type FocusActionName = "start" | "pause" | "reset" | "skip";
export type FocusMode = "work" | "shortBreak" | "longBreak";

export interface UIState {
  searchQuery: string;
  activeGoalId: string | null;
  /** A day the user picked (calendar / quick add); null = follow today. */
  selectedDate: string | null;
  calendarMonth: number;
  calendarYear: number;
  analyticsPeriod: AnalyticsPeriod;
}

export interface NewTaskInput {
  title: string;
  description?: string;
  goalId?: string | null;
  /** null = the goal's queue (no date yet). */
  dueDate: string | null;
  startTime?: string | null;
  endTime?: string | null;
  eisenhower?: TaskDTO["eisenhower"];
  isPriority?: boolean;
  subtasks?: { title: string; completed?: boolean }[];
}
export type TaskPatch = Partial<
  Pick<TaskDTO, "title" | "description" | "goalId" | "dueDate" | "startTime" | "endTime" | "eisenhower" | "isPriority" | "completed">
>;

interface Store {
  data: BootstrapDTO;
  today: string;
  online: boolean;
  /** Estimated server clock minus local clock, in ms. */
  serverOffset: number;
  ui: UIState;
  setUi: (patch: Partial<UIState>) => void;
  refresh: () => Promise<void>;

  createTask: (input: NewTaskInput) => Promise<TaskDTO | null>;
  updateTask: (id: string, patch: TaskPatch) => Promise<TaskDTO | null>;
  /** quiet = the caller already played the "pop". */
  toggleComplete: (id: string, opts?: { quiet?: boolean }) => void;
  /** Put a task on a day, or back into its goal's queue with null. */
  scheduleTask: (id: string, date: string | null) => Promise<boolean>;
  toggleFrog: (id: string) => void;
  clearFrog: () => void;
  /** Removes at once with an "Undo" toast; the server delete is sent after 5 s. */
  deleteTask: (id: string) => Promise<boolean>;
  /** Same for several tasks at once (one bulk request). The caller confirms first. */
  deleteTasks: (ids: string[], label: string) => void;
  addSubtask: (taskId: string, title: string) => Promise<TaskDTO | null>;
  updateSubtask: (taskId: string, subId: string, patch: { title?: string; completed?: boolean }) => Promise<void>;
  deleteSubtask: (taskId: string, subId: string) => Promise<void>;

  createGoal: () => Promise<void>;
  editGoal: (id: string) => Promise<void>;
  /** Asks first; resolves true once the goal is deleted. */
  deleteGoal: (id: string) => Promise<boolean>;

  focusAction: (action: FocusActionName) => Promise<FocusDTO | null>;
  setFocusMode: (mode: FocusMode) => Promise<void>;
  /** Start a focus session on a task (a task is required to focus). */
  startFocus: (taskId: string) => Promise<FocusDTO | null>;
  /** Start the unlocked break with the chosen reward. */
  startBreak: (mode: "shortBreak" | "longBreak", activity: string | null) => Promise<void>;
  /** Pop-ups of the focus flow: pick a task to start, pick a reward after a session. */
  picker: FocusPicker;
  setPicker: (p: FocusPicker) => void;
  attachTask: (taskId: string | null) => Promise<void>;
  applyFocus: (focus: FocusDTO, serverTime?: number) => void;
  handleEvents: (events: XpEvent[] | undefined) => void;
  updateSettings: (patch: Partial<UserSettings>) => Promise<boolean>;
  setUser: (user: UserDTO) => void;
  setGoogle: (google: GoogleStatusDTO) => void;

  editingTaskId: string | null | undefined; // undefined = closed, null = new task
  openTaskEditor: (id: string | null) => void;
  closeTaskEditor: () => void;
  overlayOpen: boolean;
  setOverlayOpen: (open: boolean) => void;
  /** The "Session done" moment after a focus session ran out. */
  sessionDone: SessionDone | null;
  setSessionDone: (s: SessionDone | null) => void;
  /** "Just 2 minutes": armed until the session starts, then active until answered. */
  twoMin: "armed" | "active" | null;
  setTwoMin: (v: "armed" | "active" | null) => void;
  /** Saves the whole personal rewards list. */
  saveRewardItems: (items: RewardItem[]) => Promise<boolean>;
  /** Spends sessions on a reward; false (with a toast) when it can't be afforded. */
  redeemReward: (id: string) => Promise<boolean>;
  /** Level just reached, shown as a celebration until dismissed. */
  levelUp: number | null;
  dismissLevelUp: () => void;
}

export interface SessionDone {
  minutes: number;
  taskTitle: string | null;
}

/** "task" = pick a task and start; "switch" = change the task of a session in progress; "break" = pick a reward. */
export type FocusPicker = "task" | "switch" | "break" | null;

const StoreContext = createContext<Store | null>(null);

export function useStore() {
  const s = useContext(StoreContext);
  if (!s) throw new Error("useStore must be used inside <StoreProvider>");
  return s;
}

const SYNC_INTERVAL_MS = 30_000;

export function StoreProvider({ initial, children }: { initial: BootstrapDTO; children: ReactNode }) {
  const toast = useToast();
  const { confirm, goalDialog } = useDialogs();
  const [data, setData] = useState<BootstrapDTO>(initial);
  const [serverOffset, setServerOffset] = useState(() => initial.serverTime - Date.now());
  // Server-computed date (user time zone) until hydrated, then the device clock.
  const nowMinute = useNow(60_000);
  const today = nowMinute === null ? initial.today : toDateStr(new Date(nowMinute));
  const [online, setOnline] = useState(true);
  const [ui, setUiState] = useState<UIState>(() => {
    const [y, m] = initial.today.split("-").map(Number);
    return {
      searchQuery: "",
      activeGoalId: null,
      selectedDate: null,
      calendarMonth: m - 1,
      calendarYear: y,
      analyticsPeriod: "week",
    };
  });
  const [editingTaskId, setEditingTaskId] = useState<string | null | undefined>(undefined);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [sessionDone, setSessionDone] = useState<SessionDone | null>(null);
  const [twoMin, setTwoMin] = useState<"armed" | "active" | null>(null);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const [picker, setPicker] = useState<FocusPicker>(null);
  const refreshing = useRef(false);
  const refreshToken = useRef(0);
  // Bumped when a local (optimistic) change starts and ends; a sync that started before
  // the latest change, or while one is in flight, must not overwrite it.
  const mutationSeq = useRef(0);
  const pendingMutations = useRef(0);
  // Tasks deleted locally whose server delete waits for the Undo window to pass.
  const hiddenIds = useRef(new Set<string>());
  const deleteBatches = useRef(new Map<number, () => void>());

  const track = useCallback(async <T,>(run: () => Promise<T>): Promise<T> => {
    mutationSeq.current++;
    pendingMutations.current++;
    try {
      return await run();
    } finally {
      pendingMutations.current--;
      mutationSeq.current++;
    }
  }, []);

  const setUi = useCallback((patch: Partial<UIState>) => setUiState((u) => ({ ...u, ...patch })), []);

  const handleEvents = useCallback(
    (events: XpEvent[] | undefined) => {
      if (!events?.length) return;
      for (const e of events) {
        if (e.amount > 0) toast(`+${e.amount} XP · ${e.reason}`, "xp");
        else if (e.amount < 0) toast(`${e.amount} XP · ${e.reason}`, "info");
        if (e.leveledUp) setLevelUp(e.level);
      }
      const last = events[events.length - 1];
      setData((d) => ({ ...d, user: { ...d.user, xp: last.total } }));
    },
    [toast],
  );

  const fail = useCallback(
    (err: unknown) => {
      const msg = err instanceof ApiClientError ? err.message : "Something went wrong";
      if (err instanceof ApiClientError && err.status === 0) setOnline(false);
      toast(msg, "error");
    },
    [toast],
  );

  /** force = explicit reload (after an error, an import...): always applies the result. */
  const sync = useCallback(
    async (force: boolean) => {
      if (refreshing.current && !force) return;
      refreshing.current = true;
      const token = ++refreshToken.current;
      const startedAt = mutationSeq.current;
      try {
        const fresh = await api<BootstrapDTO>("/api/bootstrap");
        if (token !== refreshToken.current) return; // a newer sync superseded this one
        setServerOffset(fresh.serverTime - Date.now());
        setOnline(true);
        const stale = !force && (mutationSeq.current !== startedAt || pendingMutations.current > 0);
        if (!stale) {
          const hidden = hiddenIds.current;
          setData(hidden.size ? { ...fresh, tasks: fresh.tasks.filter((t) => !hidden.has(t.id)) } : fresh);
        }
        handleEvents(fresh.events);
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 0) setOnline(false);
      } finally {
        if (token === refreshToken.current) refreshing.current = false;
      }
    },
    [handleEvents],
  );
  const refresh = useCallback(() => sync(true), [sync]);

  // Keep in sync with the mobile app / other tabs, and roll over at midnight.
  useEffect(() => {
    const onFocus = () => {
      if (!document.hidden) sync(false);
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("online", onFocus);
    const timer = setInterval(() => !document.hidden && sync(false), SYNC_INTERVAL_MS);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("online", onFocus);
      clearInterval(timer);
    };
  }, [sync]);

  // ---------- local mutation helpers ----------
  const putTask = useCallback((task: TaskDTO) => {
    setData((d) => {
      const exists = d.tasks.some((t) => t.id === task.id);
      let tasks = exists ? d.tasks.map((t) => (t.id === task.id ? task : t)) : [...d.tasks, task];
      if (task.isPriority) tasks = tasks.map((t) => (t.id !== task.id && t.isPriority ? { ...t, isPriority: false } : t));
      return { ...d, tasks };
    });
  }, []);

  const patchLocalTask = useCallback((id: string, patch: Partial<TaskDTO>) => {
    setData((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  }, []);

  // ---------- tasks ----------
  const createTask = useCallback(
    async (input: NewTaskInput) => {
      try {
        const { task } = await track(() => api<{ task: TaskDTO }>("/api/tasks", { method: "POST", body: input }));
        putTask(task);
        setData((d) => (d.streakDays.includes(today) ? d : { ...d, streakDays: [...d.streakDays, today] }));
        return task;
      } catch (err) {
        fail(err);
        return null;
      }
    },
    [putTask, fail, today, track],
  );

  const updateTask = useCallback(
    async (id: string, patch: TaskPatch) => {
      try {
        const res = await track(() =>
          api<{ task: TaskDTO; events: XpEvent[] }>(`/api/tasks/${id}`, {
            method: "PATCH",
            body: patch,
          }),
        );
        putTask(res.task);
        handleEvents(res.events);
        return res.task;
      } catch (err) {
        fail(err);
        refresh();
        return null;
      }
    },
    [putTask, handleEvents, fail, refresh, track],
  );

  const toggleComplete = useCallback(
    (id: string, opts: { quiet?: boolean } = {}) => {
      const t = data.tasks.find((x) => x.id === id);
      if (!t) return;
      const completed = !t.completed;
      patchLocalTask(id, { completed, isPriority: completed ? false : t.isPriority });
      updateTask(id, { completed });
      if (!completed) return;
      if (!opts.quiet) playPop();
      // Last open task planned for today: a small "Day cleared" moment, once per day.
      if (t.dueDate === today) {
        const todays = data.tasks.filter((x) => x.dueDate === today);
        const othersOpen = todays.some((x) => x.id !== id && !x.completed);
        if (!othersOpen && readPref<string>(PREF.dayCleared, "") !== today) {
          writePref(PREF.dayCleared, today);
          setTimeout(
            () => celebrate({ title: "Day cleared", sub: `All ${todays.length} task${todays.length === 1 ? "" : "s"} for today are done.` }),
            350,
          );
        }
      }
    },
    [data.tasks, patchLocalTask, updateTask, today],
  );

  const scheduleTask = useCallback(
    async (id: string, date: string | null) => {
      patchLocalTask(id, { dueDate: date });
      const updated = await updateTask(id, { dueDate: date });
      if (updated) {
        toast(
          date === null ? "Moved to the queue" : date === today ? "Added to today" : `Scheduled for ${fmtDateShort(date)}`,
          "success",
        );
      }
      return !!updated;
    },
    [patchLocalTask, updateTask, toast, today],
  );

  const toggleFrog = useCallback(
    (id: string) => {
      const t = data.tasks.find((x) => x.id === id);
      if (!t) return;
      const isPriority = !t.isPriority;
      setData((d) => ({
        ...d,
        tasks: d.tasks.map((x) =>
          x.id === id ? { ...x, isPriority } : isPriority && x.isPriority ? { ...x, isPriority: false } : x,
        ),
      }));
      updateTask(id, { isPriority });
    },
    [data.tasks, updateTask],
  );

  const clearFrog = useCallback(() => {
    const flagged = data.tasks.filter((t) => t.isPriority);
    setData((d) => ({ ...d, tasks: d.tasks.map((t) => (t.isPriority ? { ...t, isPriority: false } : t)) }));
    flagged.forEach((t) => updateTask(t.id, { isPriority: false }));
  }, [data.tasks, updateTask]);

  /** Hides the tasks now; the server delete runs after the 5 s Undo window. */
  const removeTasks = useCallback(
    (ids: string[], label: string) => {
      const idSet = new Set(ids);
      const removed = data.tasks.map((t, index) => ({ t, index })).filter(({ t }) => idSet.has(t.id));
      if (!removed.length) return false;
      ids.forEach((id) => hiddenIds.current.add(id));
      setData((d) => ({ ...d, tasks: d.tasks.filter((t) => !idSet.has(t.id)) }));
      const key = Date.now() + Math.random();
      const unhide = () => ids.forEach((id) => hiddenIds.current.delete(id));
      const restore = () =>
        setData((d) => {
          const tasks = [...d.tasks];
          for (const { t, index } of removed) {
            if (!tasks.some((x) => x.id === t.id)) tasks.splice(Math.min(index, tasks.length), 0, t);
          }
          return { ...d, tasks };
        });
      const send = (keepalive = false) =>
        ids.length === 1
          ? keepalive
            ? fetch(`/api/tasks/${ids[0]}`, { method: "DELETE", keepalive: true, credentials: "same-origin" })
            : api(`/api/tasks/${ids[0]}`, { method: "DELETE" })
          : keepalive
            ? fetch("/api/tasks/bulk-delete", {
                method: "POST",
                keepalive: true,
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ids }),
              })
            : api("/api/tasks/bulk-delete", { method: "POST", body: { ids } });
      const commit = async () => {
        clearTimeout(timer);
        deleteBatches.current.delete(key);
        try {
          await track(() => send());
        } catch (err) {
          restore();
          fail(err);
        } finally {
          unhide();
        }
      };
      const timer = setTimeout(commit, 5000);
      // Leaving the page inside the Undo window still deletes.
      deleteBatches.current.set(key, () => {
        clearTimeout(timer);
        send(true);
      });
      toast(label, "info", {
        action: {
          label: "Undo",
          run: () => {
            clearTimeout(timer);
            deleteBatches.current.delete(key);
            unhide();
            restore();
          },
        },
      });
      return true;
    },
    [data.tasks, fail, toast, track],
  );

  useEffect(() => {
    const flush = () => {
      deleteBatches.current.forEach((run) => run());
      deleteBatches.current.clear();
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  const deleteTask = useCallback(
    async (id: string) => {
      const t = data.tasks.find((x) => x.id === id);
      return removeTasks([id], t ? `Deleted "${t.title.length > 32 ? t.title.slice(0, 31) + "…" : t.title}"` : "Task deleted");
    },
    [data.tasks, removeTasks],
  );

  const deleteTasks = useCallback(
    (ids: string[], label: string) => {
      removeTasks(ids.slice(0, 200), label);
    },
    [removeTasks],
  );

  const addSubtask = useCallback(
    async (taskId: string, title: string) => {
      if (!title.trim()) return null;
      try {
        const { task } = await track(() =>
          api<{ task: TaskDTO }>(`/api/tasks/${taskId}/subtasks`, {
            method: "POST",
            body: { title },
          }),
        );
        putTask(task);
        return task;
      } catch (err) {
        fail(err);
        return null;
      }
    },
    [putTask, fail, track],
  );

  const updateSubtask = useCallback(
    async (taskId: string, subId: string, patch: { title?: string; completed?: boolean }) => {
      setData((d) => ({
        ...d,
        tasks: d.tasks.map((t) =>
          t.id === taskId ? { ...t, subtasks: t.subtasks.map((s) => (s.id === subId ? { ...s, ...patch } : s)) } : t,
        ),
      }));
      try {
        const res = await track(() =>
          api<{ task: TaskDTO; events: XpEvent[] }>(`/api/tasks/${taskId}/subtasks/${subId}`, {
            method: "PATCH",
            body: patch,
          }),
        );
        putTask(res.task);
        handleEvents(res.events);
      } catch (err) {
        fail(err);
        refresh();
      }
    },
    [putTask, handleEvents, fail, refresh, track],
  );

  const deleteSubtask = useCallback(
    async (taskId: string, subId: string) => {
      setData((d) => ({
        ...d,
        tasks: d.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subId) } : t)),
      }));
      try {
        const { task } = await track(() =>
          api<{ task: TaskDTO }>(`/api/tasks/${taskId}/subtasks/${subId}`, { method: "DELETE" }),
        );
        putTask(task);
      } catch (err) {
        fail(err);
        refresh();
      }
    },
    [putTask, fail, refresh, track],
  );

  // ---------- goals ----------
  const createGoal = useCallback(async () => {
    const res = await goalDialog({
      title: "New goal",
      submitLabel: "Create goal",
      initialColor: GOAL_COLORS[Math.floor(Math.random() * GOAL_COLORS.length)],
    });
    if (!res) return;
    try {
      const { goal } = await track(() =>
        api<{ goal: GoalDTO }>("/api/goals", {
          method: "POST",
          body: { title: res.name, color: res.color },
        }),
      );
      setData((d) => ({ ...d, goals: [...d.goals, goal] }));
      toast("New Goal created!", "success");
    } catch (err) {
      fail(err);
    }
  }, [goalDialog, toast, fail, track]);

  const editGoal = useCallback(
    async (id: string) => {
      const g = data.goals.find((x) => x.id === id);
      if (!g) return;
      const res = await goalDialog({ title: "Edit goal", initialName: g.title, initialColor: g.color });
      if (!res) return;
      try {
        const { goal } = await track(() =>
          api<{ goal: GoalDTO }>(`/api/goals/${id}`, {
            method: "PATCH",
            body: { title: res.name, color: res.color },
          }),
        );
        setData((d) => ({ ...d, goals: d.goals.map((x) => (x.id === id ? goal : x)) }));
        toast("Goal updated", "success");
      } catch (err) {
        fail(err);
      }
    },
    [data.goals, goalDialog, toast, fail, track],
  );

  const deleteGoal = useCallback(
    async (id: string) => {
      const g = data.goals.find((x) => x.id === id);
      if (!g) return false;
      const ok = await confirm({
        title: `Delete "${g.title}"?`,
        message: "Tasks in this goal will become uncategorized.",
        confirmLabel: "Delete goal",
        danger: true,
      });
      if (!ok) return false;
      try {
        await track(() => api(`/api/goals/${id}`, { method: "DELETE" }));
        setData((d) => ({
          ...d,
          goals: d.goals.filter((x) => x.id !== id),
          tasks: d.tasks.map((t) => (t.goalId === id ? { ...t, goalId: null } : t)),
        }));
        setUiState((u) => (u.activeGoalId === id ? { ...u, activeGoalId: null } : u));
        return true;
      } catch (err) {
        fail(err);
        return false;
      }
    },
    [data.goals, confirm, fail, track],
  );

  // ---------- focus ----------
  const applyFocus = useCallback((focus: FocusDTO, serverTime?: number) => {
    setData((d) => ({ ...d, focus }));
    if (serverTime) setServerOffset(serverTime - Date.now());
  }, []);

  const focusAction = useCallback(
    async (action: FocusActionName) => {
      try {
        const res = await track(() =>
          api<{ focus: FocusDTO; events: XpEvent[]; serverTime: number }>("/api/focus", {
            method: "POST",
            body: { action },
          }),
        );
        applyFocus(res.focus, res.serverTime);
        handleEvents(res.events);
        return res.focus;
      } catch (err) {
        fail(err);
        return null;
      }
    },
    [applyFocus, handleEvents, fail, track],
  );

  const setFocusMode = useCallback(
    async (mode: FocusMode) => {
      try {
        const res = await track(() =>
          api<{ focus: FocusDTO; serverTime: number }>("/api/focus", {
            method: "POST",
            body: { action: "mode", mode },
          }),
        );
        applyFocus(res.focus, res.serverTime);
      } catch (err) {
        fail(err);
      }
    },
    [applyFocus, fail, track],
  );

  const startFocus = useCallback(
    async (taskId: string) => {
      setData((d) => ({ ...d, focus: { ...d.focus, attachedTaskId: taskId } }));
      try {
        const res = await track(() =>
          api<{ focus: FocusDTO; events: XpEvent[]; serverTime: number }>("/api/focus", {
            method: "POST",
            body: { action: "start", taskId },
          }),
        );
        applyFocus(res.focus, res.serverTime);
        handleEvents(res.events);
        return res.focus;
      } catch (err) {
        fail(err);
        refresh(); // roll back the optimistic attachedTaskId
        return null;
      }
    },
    [applyFocus, handleEvents, fail, refresh, track],
  );

  const startBreak = useCallback(
    async (mode: "shortBreak" | "longBreak", activity: string | null) => {
      try {
        const res = await track(() =>
          api<{ focus: FocusDTO; serverTime: number }>("/api/focus", {
            method: "POST",
            body: { action: "break", mode, activity },
          }),
        );
        applyFocus(res.focus, res.serverTime);
      } catch (err) {
        fail(err);
      }
    },
    [applyFocus, fail, track],
  );

  const attachTask = useCallback(
    async (taskId: string | null) => {
      setData((d) => ({ ...d, focus: { ...d.focus, attachedTaskId: taskId } }));
      try {
        const res = await track(() =>
          api<{ focus: FocusDTO; serverTime: number }>("/api/focus", {
            method: "POST",
            body: { action: "attach", taskId },
          }),
        );
        applyFocus(res.focus, res.serverTime);
      } catch (err) {
        fail(err);
        refresh(); // roll back the optimistic attachedTaskId
      }
    },
    [applyFocus, fail, refresh, track],
  );

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      try {
        const res = await track(() =>
          api<{ user: UserDTO; focus: FocusDTO }>("/api/settings", { method: "PATCH", body: patch }),
        );
        setData((d) => ({ ...d, user: res.user, focus: res.focus }));
        return true;
      } catch (err) {
        fail(err);
        return false;
      }
    },
    [fail, track],
  );

  const saveRewardItems = useCallback(
    async (items: RewardItem[]) => {
      try {
        const res = await track(() =>
          api<{ user: UserDTO; focus: FocusDTO }>("/api/settings", { method: "PATCH", body: { rewardItems: items } }),
        );
        setData((d) => ({ ...d, user: res.user, focus: res.focus }));
        return true;
      } catch (err) {
        fail(err);
        return false;
      }
    },
    [fail, track],
  );

  const redeemReward = useCallback(
    async (id: string) => {
      try {
        const res = await track(() =>
          api<{ user: UserDTO; balance: number }>("/api/rewards/redeem", { method: "POST", body: { id } }),
        );
        setData((d) => ({ ...d, user: res.user }));
        return true;
      } catch (err) {
        fail(err);
        return false;
      }
    },
    [fail, track],
  );

  const setUser = useCallback((user: UserDTO) => setData((d) => ({ ...d, user })), []);
  const setGoogle = useCallback((google: GoogleStatusDTO) => setData((d) => ({ ...d, google })), []);

  const value = useMemo<Store>(
    () => ({
      data,
      today,
      online,
      serverOffset,
      ui,
      setUi,
      refresh,
      createTask,
      updateTask,
      toggleComplete,
      scheduleTask,
      toggleFrog,
      clearFrog,
      deleteTask,
      deleteTasks,
      addSubtask,
      updateSubtask,
      deleteSubtask,
      createGoal,
      editGoal,
      deleteGoal,
      focusAction,
      setFocusMode,
      startFocus,
      startBreak,
      picker,
      setPicker,
      attachTask,
      applyFocus,
      handleEvents,
      updateSettings,
      setUser,
      setGoogle,
      editingTaskId,
      openTaskEditor: setEditingTaskId,
      closeTaskEditor: () => setEditingTaskId(undefined),
      overlayOpen,
      setOverlayOpen,
      sessionDone,
      setSessionDone,
      twoMin,
      setTwoMin,
      saveRewardItems,
      redeemReward,
      levelUp,
      dismissLevelUp: () => setLevelUp(null),
    }),
    [
      data, today, online, serverOffset, ui, setUi, refresh, createTask, updateTask, toggleComplete, scheduleTask, toggleFrog,
      clearFrog, deleteTask, deleteTasks, addSubtask, updateSubtask, deleteSubtask, createGoal, editGoal, deleteGoal,
      focusAction, setFocusMode, startFocus, startBreak, picker, attachTask, applyFocus, handleEvents, updateSettings, setUser, setGoogle, editingTaskId, overlayOpen,
      sessionDone, twoMin, saveRewardItems, redeemReward, levelUp,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

// ---------- selectors (ported from shared.js) ----------
export function tasksForDate(tasks: TaskDTO[], date: string) {
  return tasks.filter((t) => t.dueDate === date);
}

export function completionRate(tasks: TaskDTO[], date: string) {
  const list = tasksForDate(tasks, date);
  if (!list.length) return 0;
  return Math.round((list.filter((t) => t.completed).length / list.length) * 100);
}

export function todayTasks(tasks: TaskDTO[], today: string, activeGoalId: string | null) {
  let list = tasksForDate(tasks, today);
  if (activeGoalId) list = list.filter((t) => t.goalId === activeGoalId);
  return list;
}

export function frogTask(tasks: TaskDTO[], today: string) {
  return tasks.find((t) => t.isPriority && !t.completed && t.dueDate === today);
}
