"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ToastProvider } from "@/lib/client/toast";
import { DialogProvider } from "@/lib/client/dialogs";
import { StoreProvider, useStore } from "@/lib/client/store";
import { FocusTimerProvider } from "@/lib/client/timer";
import { AmbientProvider } from "@/lib/client/ambient";
import type { BootstrapDTO } from "@/lib/shared/types";
import Sidebar, { MobileNav } from "./Sidebar";
import Header from "./Header";
import TaskEditor from "./TaskEditor";
import FocusOverlay from "./FocusOverlay";
import FocusPickers from "./FocusPickers";
import LevelUp from "./LevelUp";
import SessionDone from "./SessionDone";
import Celebrations from "./Celebrations";
import AskAi from "./AskAi";

export default function AppShell({ initial, children }: { initial: BootstrapDTO; children: ReactNode }) {
  return (
    <ToastProvider>
      <DialogProvider>
        <StoreProvider initial={initial}>
          <FocusTimerProvider>
            <AmbientProvider>
              <Shell initialEvents={initial.events}>{children}</Shell>
            </AmbientProvider>
          </FocusTimerProvider>
        </StoreProvider>
      </DialogProvider>
    </ToastProvider>
  );
}

function Shell({ children, initialEvents }: { children: ReactNode; initialEvents: BootstrapDTO["events"] }) {
  const pathname = usePathname();
  const { data, handleEvents, editingTaskId, openTaskEditor } = useStore();
  // A running focus session on the Focus page: dim the chrome so only the timer matters.
  const quiet = pathname === "/focus" && data.focus.running && data.focus.mode === "work";

  // XP earned by a focus session that finished while no device was open.
  useEffect(() => {
    handleEvents(initialEvents);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Shortcuts: Ctrl+K (search), Ctrl+N (new task). Esc is handled per layer (lib/client/escape).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        document.getElementById("search-input")?.focus();
      }
      if (e.ctrlKey && e.key.toLowerCase() === "n" && editingTaskId === undefined) {
        e.preventDefault();
        const quick = document.getElementById("quick-add-input");
        if (quick) quick.focus();
        else openTaskEditor(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [editingTaskId, openTaskEditor]);

  return (
    <>
      <div className={`app ${quiet ? "quiet" : ""}`}>
        <Sidebar />
        <main className="main">
          <Header />
          <div className={`content ${pathname === "/calendar" ? "content-wide" : ""}`} id="content">
            {children}
          </div>
        </main>
        <MobileNav />
      </div>
      <TaskEditor />
      <FocusOverlay />
      <FocusPickers />
      <SessionDone />
      <LevelUp />
      <Celebrations />
      <AskAi />
    </>
  );
}
