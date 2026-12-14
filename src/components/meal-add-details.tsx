"use client";

import { lazy, Suspense, useLayoutEffect, useState, type SyntheticEvent } from "react";
import { addMealItem } from "@/app/actions/meals";
import { FoodSearchPicker } from "@/components/food-search-picker";
import { SubmitButton } from "@/components/submit-button";
import type { FoodSuggestion, MealType } from "@/types/domain";
import { scrollOffsetForAnchor } from "@/lib/scroll-anchor";

const InlineFoodMealForm=lazy(()=>import("@/components/inline-food-meal-form").then(module=>({default:module.InlineFoodMealForm})));

function CreationRequestId() {
  const [requestId] = useState(() => crypto.randomUUID());
  return <input type="hidden" name="creationRequestId" value={requestId} />;
}

type StoredAnchor = { key: string; itemCount: number; top: number };

export function MealAddDetails({ date, mealType, foods, itemCount }: { date: string; mealType: MealType; foods: FoodSuggestion[]; itemCount: number }) {
  const [opened, setOpened] = useState(false);
  const [mode,setMode]=useState<"search"|"create">("search");
  const [inlineRequestId,setInlineRequestId]=useState<string|null>(null);
  const [inlineBaseItemCount,setInlineBaseItemCount]=useState<number|null>(null);
  const [inlineCompleted,setInlineCompleted]=useState(false);
  const anchorKey = `meal-add-anchor:${date}:${mealType}`;

  useLayoutEffect(() => {
    const raw = document.documentElement.dataset.mealAddAnchor;
    if (!raw) return;
    let anchor: StoredAnchor;
    try {
      anchor = JSON.parse(raw) as StoredAnchor;
    } catch {
      delete document.documentElement.dataset.mealAddAnchor;
      return;
    }
    if (anchor.key !== anchorKey || itemCount <= anchor.itemCount) return;
    let frame = 0;
    // Safari/React can restore focus after the RSC commit. Keep the visual
    // anchor active through that late restoration instead of correcting once.
    let framesRemaining = 30;
    const restore = () => {
      const card = document.querySelector<HTMLElement>(`.meal-card[data-meal-type="${mealType}"]`);
      if (card) {
        const offset = scrollOffsetForAnchor(anchor.top, card.getBoundingClientRect().top);
        if (Math.abs(offset) >= 1) window.scrollBy(0, offset);
      }
      framesRemaining -= 1;
      if (framesRemaining > 0) frame = window.requestAnimationFrame(restore);
      else delete document.documentElement.dataset.mealAddAnchor;
    };
    frame = window.requestAnimationFrame(restore);
    return () => window.cancelAnimationFrame(frame);
  }, [anchorKey, itemCount, mealType]);

  useLayoutEffect(()=>{
    if(!inlineCompleted||inlineBaseItemCount===null||itemCount<=inlineBaseItemCount)return;
    let frame=0;
    frame=window.requestAnimationFrame(()=>{
      frame=window.requestAnimationFrame(()=>{
        setMode("search");setInlineRequestId(null);setInlineBaseItemCount(null);setInlineCompleted(false);
      });
    });
    return()=>window.cancelAnimationFrame(frame);
  },[inlineCompleted,inlineBaseItemCount,itemCount]);

  function rememberVisualAnchor(event: SyntheticEvent<HTMLFormElement>) {
    if(event.type==="pointerdown"&&!(event.target as HTMLElement).closest('button[type="submit"],button:not([type])'))return;
    const card = event.currentTarget.closest<HTMLElement>(".meal-card");
    if (!card) return;
    let alreadyStored=false;
    try { const current=JSON.parse(document.documentElement.dataset.mealAddAnchor??"null") as StoredAnchor|null;
      alreadyStored=current?.key===anchorKey&&current.itemCount===itemCount;
    } catch { alreadyStored=false; }
    if (!alreadyStored) {
      document.documentElement.dataset.mealAddAnchor = JSON.stringify({
        key: anchorKey,
        itemCount,
        top: card.getBoundingClientRect().top,
      });
    }
    if(event.type==="submit"&&document.activeElement instanceof HTMLElement)document.activeElement.blur();
  }

  function openInlineCreate(){setInlineRequestId(crypto.randomUUID());setInlineBaseItemCount(itemCount);setInlineCompleted(false);setMode("create");}
  function closeInlineCreate(){setMode("search");setInlineRequestId(null);setInlineBaseItemCount(null);setInlineCompleted(false);}

  return <details className="meal-add-details" open={opened} onToggle={(event) => setOpened(event.currentTarget.open)}>
    <summary>＋ 食品を追加</summary>
    {opened && <button
      type="button"
      className="meal-add-close"
      aria-label="食品追加フォームを閉じる"
      onClick={(event) => {
        const details = event.currentTarget.closest("details");
        if (!details) return;
        details.open = false;
        details.querySelector("summary")?.focus({ preventScroll: true });
      }}
    >
      <span aria-hidden="true">×</span> 閉じる
    </button>}
    {opened&&mode==="create"&&inlineRequestId?<Suspense fallback={<div className="add-form"><p className="muted">作成フォームを読み込んでいます…</p></div>}>
      <InlineFoodMealForm key={inlineRequestId} date={date} mealType={mealType} requestId={inlineRequestId} onCancel={closeInlineCreate} onSuccess={()=>setInlineCompleted(true)} onSubmit={rememberVisualAnchor}/>
    </Suspense>:opened&&<>
      <div className="inline-create-entry"><button type="button" className="small-button" onClick={openInlineCreate}>＋ 新しい食品を作成</button></div>
      {foods.length?<form action={addMealItem} className="add-form" onPointerDownCapture={rememberVisualAnchor} onSubmit={rememberVisualAnchor}>
        <input type="hidden" name="eatenOn" value={date} />
        <input type="hidden" name="mealType" value={mealType} />
        <CreationRequestId key={itemCount} />
        <FoodSearchPicker initialFoods={foods} quantityInputId={`${mealType}-quantity`} unitInputId={`${mealType}-unit`} />
        <SubmitButton className="primary" pendingLabel="追加中…">この食事に追加</SubmitButton>
      </form>:<p className="empty inline-picker-empty">登録済み食品がありません。新しい食品を作成できます。</p>}
    </>}
  </details>;
}
