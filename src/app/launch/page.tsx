import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { todayInAppTimeZone } from "@/lib/date";

export const runtime = "nodejs";

export default async function LaunchPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  redirect(`/day/${todayInAppTimeZone()}?context=today`);
}
