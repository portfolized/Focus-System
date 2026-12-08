import { redirect } from "next/navigation";

/** Rewards (level, quests, achievements) now live on Progress (same as the app). */
export default function RewardsPage() {
  redirect("/progress#rewards");
}
