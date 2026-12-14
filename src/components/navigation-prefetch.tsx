"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function NavigationPrefetch({ routes }: { routes: string[] }) {
  const router = useRouter();
  const routeKey = routes.join("\n");

  useEffect(() => {
    const prefetch = () => routes.forEach((route) => router.prefetch(route));
    const idleWindow = window as Window & { requestIdleCallback?: typeof window.requestIdleCallback; cancelIdleCallback?: typeof window.cancelIdleCallback };
    if (idleWindow.requestIdleCallback) {
      const id = idleWindow.requestIdleCallback(prefetch, { timeout: 1_200 });
      return () => idleWindow.cancelIdleCallback?.(id);
    }
    const id = globalThis.setTimeout(prefetch, 200);
    return () => globalThis.clearTimeout(id);
  // routeKey is the stable value contract; callers may create a new array each render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, routeKey]);

  return null;
}
