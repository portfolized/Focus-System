import { redirect } from "next/navigation";

/** Progress is now the Dashboard (same as the app). The browser keeps any #anchor. */
export default function ProgressPage() {
  redirect("/dashboard");
}
