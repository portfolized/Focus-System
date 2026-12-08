"use client";

import { useEffect, useRef } from "react";

/**
 * Shared Escape stack: every open layer (modal, picker, overlay) registers here and
 * Escape closes only the most recently opened one.
 */
const stack: { close: () => void }[] = [];

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== "Escape" || stack.length === 0) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  stack[stack.length - 1].close();
}

export function useEscape(close: () => void, active = true) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!active) return;
    const entry = { close: () => latest.current() };
    stack.push(entry);
    if (stack.length === 1) window.addEventListener("keydown", onKeyDown, true);
    return () => {
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
      if (stack.length === 0) window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [active]);
}
