"use client";

import { useActionState, useEffect, useRef, type SyntheticEvent } from "react";
import { createInlineFoodAndMeal, type InlineFoodMealState } from "@/app/actions/meals";
import { FoodFormFields } from "@/components/food-form-fields";
import { SubmitButton } from "@/components/submit-button";
import { useFoodSearchIndex } from "@/components/food-search-index-provider";
import type { MealType } from "@/types/domain";

export function InlineFoodMealForm({ date,mealType,requestId,onCancel,onSuccess,onSubmit }:{
  date:string;
  mealType:MealType;
  requestId:string;
  onCancel:()=>void;
  onSuccess:()=>void;
  onSubmit:(event:SyntheticEvent<HTMLFormElement>)=>void;
}) {
  const initialState:InlineFoodMealState={status:"idle"};
  const [state,formAction]=useActionState(createInlineFoodAndMeal,initialState);
  const { refreshIndex }=useFoodSearchIndex();
  const handledSuccess=useRef(false);

  useEffect(()=>{
    if(state.status!=="success"||handledSuccess.current) return;
    handledSuccess.current=true;
    onSuccess();
    void refreshIndex();
  },[state.status,onSuccess,refreshIndex]);

  return <form action={formAction} className="add-form inline-food-form" onPointerDownCapture={onSubmit} onSubmit={onSubmit}>
    <input type="hidden" name="creationRequestId" value={requestId}/>
    <input type="hidden" name="eatenOn" value={date}/>
    <input type="hidden" name="mealType" value={mealType}/>
    <div className="inline-food-heading"><div><strong>新しい食品を作成</strong><small>食品辞書への登録と、この食事への追加を同時に行います。</small></div>
      <button type="button" className="text-button" onClick={onCancel}>キャンセル</button></div>
    {state.status==="error"&&<p className="error" role="alert">{state.error}</p>}
    <FoodFormFields mealAmount/>
    <SubmitButton className="primary" pendingLabel="登録して追加中…">辞書に登録して、この食事に追加</SubmitButton>
  </form>;
}
