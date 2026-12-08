import {
  Building2,
  Car,
  ChartPie,
  CircleDollarSign,
  Coins,
  Gem,
  Gift,
  GraduationCap,
  Heart,
  House,
  Hourglass,
  Landmark,
  Laptop,
  PiggyBank,
  Plane,
  ScrollText,
  ShieldCheck,
  Star,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import type { InvestmentType, SavingsIcon } from "@/lib/shared/types";

/** The picture a savings goal carries. Keep in step with app/lib/finance.dart. */
export const SAVINGS_ICON_MAP: Record<SavingsIcon, LucideIcon> = {
  piggy: PiggyBank,
  shield: ShieldCheck,
  home: House,
  car: Car,
  plane: Plane,
  laptop: Laptop,
  school: GraduationCap,
  gift: Gift,
  heart: Heart,
  star: Star,
};

export const INVESTMENT_ICON_MAP: Record<InvestmentType, LucideIcon> = {
  stocks: TrendingUp,
  funds: ChartPie,
  crypto: Coins,
  gold: Gem,
  deposit: Landmark,
  property: Building2,
  retirement: Hourglass,
  bonds: ScrollText,
  other: CircleDollarSign,
};
