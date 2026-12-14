"use client";

import { useEffect, useRef } from "react";
import { beastPfcMask, beastPfcStatus, shouldCelebratePfcTransition } from "@/lib/beast-pfc-status";

type Props = {
  date: string;
  protein: number;
  proteinTarget: number;
  fat: number;
  fatTarget: number;
  carbs: number;
  carbsTarget: number;
  historical?: boolean;
};

export function BeastPfcStatus(props: Props) {
  const status = beastPfcStatus(props);
  const mask = beastPfcMask(status);
  const ringRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (props.historical) return;
    const storageKey = `meal-note:beast-pfc:${props.date}`;
    const previous = window.sessionStorage.getItem(storageKey);
    window.sessionStorage.setItem(storageKey, mask);
    const ring = ringRef.current;
    if (!ring || !shouldCelebratePfcTransition(previous, mask)) return;
    ring.classList.add("just-completed");
    const timeout = window.setTimeout(() => ring.classList.remove("just-completed"), 520);
    return () => window.clearTimeout(timeout);
  }, [mask, props.date, props.historical]);

  const label = props.historical
    ? props.proteinTarget > 0
      ? status.label.replace("今日のPFC達成状況", "現在の食事合計と保存済みPFC目標の比較")
      : "当日のPFC目標は未保存。リングの点灯判定なし"
    : status.label;
  return <svg ref={ringRef} className="beast-pfc-status" viewBox="0 0 44 44" role="img" aria-label={label}>
    <circle className={`protein${status.protein ? " active" : ""}`} cx="22" cy="22" r="18" />
    <circle className={`fat${status.fat ? " active" : ""}`} cx="22" cy="22" r="13" />
    <circle className={`carbs${status.carbs ? " active" : ""}`} cx="22" cy="22" r="8" />
  </svg>;
}
