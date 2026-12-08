import { redirect } from "next/navigation";

/** Stats now live on the Dashboard (same as the app). The browser keeps any #anchor. */
export default function AnalyticsPage() {
  redirect("/dashboard");
}
