import { redirect } from "next/navigation";

/** Rewards, quests and achievements now live on the Dashboard (same as the app). */
export default function RewardsPage() {
  redirect("/dashboard#rewards");
}
