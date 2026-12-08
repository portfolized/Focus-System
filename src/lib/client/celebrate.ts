"use client";

/**
 * Tiny event bus for celebration moments (confetti + banner), so any component or the
 * store can trigger one without prop drilling. Rendered by <Celebrations /> in the shell.
 */
export interface Celebration {
  title?: string;
  sub?: string;
  confetti?: boolean;
}

type Listener = (c: Celebration) => void;
const listeners = new Set<Listener>();

export function celebrate(c: Celebration) {
  listeners.forEach((l) => l(c));
}

export function onCelebrate(l: Listener) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
