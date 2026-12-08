"use client";

import { useSyncExternalStore } from "react";
import { api, ApiClientError } from "./api";
import type { AiAction } from "@/lib/shared/types";

/**
 * "Ask AI" chat state: the conversation (kept in localStorage, at most 30 messages), whether the
 * panel is open and whether a reply is on its way. Lives outside React so a reply that arrives
 * after the panel was closed still lands, and so any page can open the panel with a message.
 */

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  actions?: AiAction[];
  /** Ids of the actions already run ("Done ✓"). */
  done?: string[];
  /** Facts the assistant saved about the user with this reply ("Noted: …"). */
  remembered?: string[];
  /** The user spoke this message (hands-free: listen again after the reply is read out). */
  voice?: boolean;
  /** An error shown inline; never sent back to the server. */
  error?: boolean;
}

interface ChatState {
  open: boolean;
  messages: ChatMessage[];
  pending: boolean;
  /** Text to put in the input when the panel opens; draftKey changes each time. */
  draft: string;
  draftKey: number;
}

const KEY = "fs-ai-chat";
const MAX_KEPT = 30;
const MAX_SENT = 20;
const MAX_CHARS = 4000;

let state: ChatState = { open: false, messages: [], pending: false, draft: "", draftKey: 0 };
let loaded = false;
const listeners = new Set<() => void>();
const SERVER_STATE: ChatState = { open: false, messages: [], pending: false, draft: "", draftKey: 0 };

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(list)) {
      state = {
        ...state,
        messages: list
          .filter(
            (m): m is ChatMessage =>
              !!m && typeof m === "object" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string",
          )
          .slice(-MAX_KEPT),
      };
    }
  } catch {}
}

function set(patch: Partial<ChatState>) {
  state = { ...state, ...patch };
  if (patch.messages) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state.messages.slice(-MAX_KEPT)));
    } catch {}
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    loaded = false;
    state = { ...state, messages: [] };
    ensureLoaded();
    cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function snapshot() {
  ensureLoaded();
  return state;
}

export function useChat() {
  return useSyncExternalStore(subscribe, snapshot, () => SERVER_STATE);
}

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random()));

/** Opens the panel; [draft] prefills the input without sending it. */
export function openChat(draft?: string) {
  ensureLoaded();
  set(typeof draft === "string" ? { open: true, draft, draftKey: state.draftKey + 1 } : { open: true });
}

export function closeChat() {
  set({ open: false });
}

export function newChat() {
  set({ messages: [] });
}

/** Marks action [actionId] of message [id] as done, so it can't run twice. */
export function markActionDone(id: string, actionId: string) {
  set({
    messages: state.messages.map((m) => (m.id === id ? { ...m, done: [...new Set([...(m.done ?? []), actionId])] } : m)),
  });
}

/** What the API gets: the last 20 real turns, starting with the user, same-role turns merged. */
function payload(messages: ChatMessage[]) {
  const turns: { role: "user" | "assistant"; content: string }[] = [];
  for (const m of messages) {
    if (m.error || !m.content.trim()) continue;
    const last = turns[turns.length - 1];
    if (last && last.role === m.role) last.content = `${last.content}\n\n${m.content}`.slice(-MAX_CHARS);
    else turns.push({ role: m.role, content: m.content.slice(0, MAX_CHARS) });
  }
  let recent = turns.slice(-MAX_SENT);
  while (recent.length && recent[0].role !== "user") recent = recent.slice(1);
  return recent;
}

/** Adds the user's message and asks the server. Errors show up inline as an assistant bubble. */
export async function sendChat(text: string, opts: { voice?: boolean } = {}) {
  ensureLoaded();
  const content = text.trim().slice(0, MAX_CHARS);
  if (!content || state.pending) return;
  // Drop earlier error bubbles: the new message is a fresh attempt.
  const mine: ChatMessage = { id: newId(), role: "user", content, ...(opts.voice ? { voice: true } : {}) };
  const messages = [...state.messages.filter((m) => !m.error), mine].slice(-MAX_KEPT);
  set({ messages, pending: true, open: true });
  await ask(messages);
}

/** Sends the conversation again after an error. */
export async function retryChat() {
  if (state.pending) return;
  const messages = state.messages.filter((m) => !m.error);
  if (!messages.length || messages[messages.length - 1].role !== "user") return;
  set({ messages, pending: true });
  await ask(messages);
}

async function ask(messages: ChatMessage[]) {
  try {
    const res = await api<{ reply: string; actions?: AiAction[]; remembered?: string[] }>("/api/ai/chat", {
      method: "POST",
      body: { messages: payload(messages) },
    });
    const reply: ChatMessage = {
      id: newId(),
      role: "assistant",
      content: (res.reply ?? "").trim() || "…",
      actions: (res.actions ?? []).filter(validAction).slice(0, 12),
      remembered: (res.remembered ?? []).filter((r) => typeof r === "string" && r.trim()).slice(0, 5),
    };
    set({ messages: [...state.messages, reply].slice(-MAX_KEPT), pending: false });
  } catch (err) {
    const msg = err instanceof ApiClientError ? err.message : "Something went wrong. Please try again.";
    set({
      messages: [...state.messages, { id: newId(), role: "assistant" as const, content: msg, error: true }].slice(-MAX_KEPT),
      pending: false,
    });
  }
}

/** A well-formed action whose requests only touch our own API. */
export function validAction(a: unknown): a is AiAction {
  if (!a || typeof a !== "object") return false;
  const o = a as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    typeof o.type === "string" &&
    typeof o.label === "string" &&
    !!o.label.trim() &&
    Array.isArray(o.requests) &&
    o.requests.every(
      (r) =>
        !!r &&
        typeof r === "object" &&
        ["POST", "PATCH", "PUT", "DELETE"].includes((r as { method?: string }).method ?? "") &&
        safeApiPath((r as { path?: unknown }).path),
    )
  );
}

/** Only same-origin "/api/…" paths, no traversal or protocol tricks. */
export function safeApiPath(p: unknown): p is string {
  return typeof p === "string" && p.startsWith("/api/") && !p.includes("..") && !p.includes("//") && !/[\\\s]/.test(p);
}
