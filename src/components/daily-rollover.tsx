"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { dateKeyInTimeZone, shouldAdvanceTodayContext } from "@/lib/daily-rollover";

let hasMountedInDocument = false;

function isStandaloneDisplay(): boolean {
  const iosNavigator = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || iosNavigator.standalone === true;
}

export function DailyRollover({ date, todayAtRender, timeZone, explicitTodayContext }: {
  date: string;
  todayAtRender: string;
  timeZone: string;
  explicitTodayContext: boolean;
}) {
  const router = useRouter();

  useEffect(() => {
    const firstMount = !hasMountedInDocument;
    hasMountedInDocument = true;
    const standaloneLaunch = firstMount && isStandaloneDisplay();
    let navigating = false;

    const updateForRollover = () => {
      if (document.visibilityState !== "visible" || navigating) return;
      const currentToday = dateKeyInTimeZone(new Date(), timeZone);
      if (!shouldAdvanceTodayContext({ routeDate: date, todayAtRender, currentToday, explicitTodayContext, standaloneLaunch })) return;
      navigating = true;
      router.replace(`/day/${currentToday}?context=today`);
    };

    updateForRollover();
    window.addEventListener("pageshow", updateForRollover);
    window.addEventListener("focus", updateForRollover);
    document.addEventListener("visibilitychange", updateForRollover);
    return () => {
      window.removeEventListener("pageshow", updateForRollover);
      window.removeEventListener("focus", updateForRollover);
      document.removeEventListener("visibilitychange", updateForRollover);
    };
  }, [date, explicitTodayContext, router, timeZone, todayAtRender]);

  return null;
}
