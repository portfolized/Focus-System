import { Goal, LayoutDashboard, Sun, Timer, Wallet } from "lucide-react";

/**
 * Main navigation: the same five tabs, in the same order, as the app.
 * Settings is not a tab; it opens from the gear in the header.
 */
export const NAV = [
  { href: "/", label: "Today", icon: Sun },
  { href: "/focus", label: "Focus", icon: Timer },
  { href: "/goals", label: "Goals", icon: Goal },
  { href: "/finance", label: "Finance", icon: Wallet },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
] as const;
