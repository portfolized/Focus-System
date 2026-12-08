import { redirect } from "next/navigation";

/** The Focus hub now lives on the Stats page (same structure as the app). Old links still work. */
export default function WellbeingPage() {
  redirect("/analytics#hub");
}
