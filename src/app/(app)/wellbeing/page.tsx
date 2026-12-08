import { redirect } from "next/navigation";

/** The Focus hub (screen time & reels) now lives on the Dashboard (same as the app). */
export default function WellbeingPage() {
  redirect("/dashboard#hub");
}
