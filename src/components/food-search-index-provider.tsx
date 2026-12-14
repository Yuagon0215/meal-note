"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { FoodSearchIndexEntry } from "@/types/domain";

type IndexContextValue = {
  scope: string;
  foods: FoodSearchIndexEntry[] | null;
  updateFavorite: (foodId: string, favorite: boolean) => void;
  refreshIndex: () => Promise<void>;
};

const FoodSearchIndexContext = createContext<IndexContextValue>({ scope:"", foods:null, updateFavorite:() => undefined, refreshIndex:async()=>undefined });

export function FoodSearchIndexProvider({ userId, catalogRevision, children }: { userId:string; catalogRevision:string; children:React.ReactNode }) {
  const scope = `${userId}:${catalogRevision}`;
  const [index, setIndex] = useState<{ scope: string; foods: FoodSearchIndexEntry[] } | null>(null);
  const foods = index?.scope === scope ? index.foods : null;
  const pathname = usePathname();
  const loadedScope = useRef<string>(null);
  const requestId = useRef(0);
  const previousPathname = useRef(pathname);
  const deleteHoldPathname = useRef(pathname);

  useEffect(()=>{
    if(deleteHoldPathname.current!==pathname){
      delete document.documentElement.dataset.templateLayoutHold;
      document.documentElement.style.removeProperty("--template-layout-hold");
      delete document.documentElement.dataset.templateMealType;
      delete document.documentElement.dataset.templateAnchorTop;
    }
    deleteHoldPathname.current=pathname;
  },[pathname]);

  const loadFoods = useCallback(async(signal?:AbortSignal) => {
    const id = ++requestId.current;
    try {
      const response = await fetch("/api/foods/index", { signal,cache:"no-store" });
      if (!response.ok) return;
      const data = await response.json() as { foods:FoodSearchIndexEntry[] };
      if (signal?.aborted || id !== requestId.current) return;
      setIndex({ scope, foods: data.foods });
      loadedScope.current = scope;
    } catch (error) {
      if ((error as Error).name !== "AbortError" && id === requestId.current) {
        setIndex(null);
        loadedScope.current = null;
      }
    }
  }, [scope]);

  useEffect(() => {
    const shouldRefresh = loadedScope.current !== scope || pathname.startsWith("/foods") || previousPathname.current.startsWith("/foods");
    previousPathname.current = pathname;
    if (!shouldRefresh) return;
    const controller = new AbortController();
    const idleWindow = window as typeof window & { requestIdleCallback?: (callback:() => void, options?:{ timeout:number }) => number; cancelIdleCallback?: (id:number) => void };
    const idleId = idleWindow.requestIdleCallback?.(() => void loadFoods(controller.signal), { timeout:1200 });
    const timerId = idleId === undefined ? window.setTimeout(() => void loadFoods(controller.signal), 100) : undefined;
    return () => {
      controller.abort();
      if (idleId !== undefined) idleWindow.cancelIdleCallback?.(idleId);
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [scope, pathname, loadFoods]);

  const updateFavorite = useCallback((foodId:string, favorite:boolean) => {
    setIndex(current => current?.scope === scope
      ? { scope, foods: current.foods.map(food => food.id === foodId ? { ...food, isFavorite: favorite } : food) }
      : current);
  }, [scope]);
  const refreshIndex = useCallback(() => loadFoods(), [loadFoods]);
  const value = useMemo(() => ({ scope, foods, updateFavorite,refreshIndex }), [scope, foods, updateFavorite,refreshIndex]);
  return <FoodSearchIndexContext.Provider value={value}>{children}</FoodSearchIndexContext.Provider>;
}

export function useFoodSearchIndex(): IndexContextValue {
  return useContext(FoodSearchIndexContext);
}
