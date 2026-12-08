import { redirect } from "next/navigation";

/** Stats now live on Progress (same as the app). The browser keeps any #anchor. */
export default function AnalyticsPage() {
  redirect("/progress");
}
