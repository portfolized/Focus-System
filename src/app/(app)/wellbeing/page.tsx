import { redirect } from "next/navigation";

/** The Focus hub (screen time & reels) now lives on Progress (same as the app). */
export default function WellbeingPage() {
  redirect("/progress#hub");
}
