import { BarChart3, Goal, Settings, Sun, Timer, Trophy } from "lucide-react";

/** Main navigation, in the same order as the app's bottom tabs. The Focus hub lives on Stats. */
export const NAV = [
  { href: "/", label: "Today", icon: Sun },
  { href: "/focus", label: "Focus", icon: Timer },
  { href: "/goals", label: "Goals", icon: Goal },
  { href: "/analytics", label: "Stats", icon: BarChart3 },
  { href: "/rewards", label: "Rewards", icon: Trophy },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;
