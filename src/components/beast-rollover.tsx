"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { dateKeyInTimeZone, shouldRefreshTodayDashboard } from "@/lib/daily-rollover";

export function BeastRollover({ renderedToday, timeZone }: { renderedToday: string; timeZone: string }) {
  const router = useRouter();

  useEffect(() => {
    let refreshing = false;
    const refreshForRollover = () => {
      if (document.visibilityState !== "visible" || refreshing) return;
      const currentToday = dateKeyInTimeZone(new Date(), timeZone);
      if (!shouldRefreshTodayDashboard(renderedToday, currentToday)) return;
      refreshing = true;
      router.refresh();
    };

    refreshForRollover();
    window.addEventListener("pageshow", refreshForRollover);
    window.addEventListener("focus", refreshForRollover);
    document.addEventListener("visibilitychange", refreshForRollover);
    return () => {
      window.removeEventListener("pageshow", refreshForRollover);
      window.removeEventListener("focus", refreshForRollover);
      document.removeEventListener("visibilitychange", refreshForRollover);
    };
  }, [renderedToday, router, timeZone]);

  return null;
}
