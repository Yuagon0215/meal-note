"use client";

import type { MealType } from "@/types/domain";
import { useMealTemplate } from "@/app/actions/templates";
import { SubmitButton } from "@/components/submit-button";

export function TemplateApplyForm({ requestId,date,mealType,templateId }:{requestId:string;date:string;mealType:MealType;templateId:string}){
  function rememberAnchor(event:React.SyntheticEvent<HTMLElement>){
    const card=event.currentTarget.closest<HTMLElement>(".meal-card");
    const panel=event.currentTarget.closest<HTMLElement>(".template-shortcut");
    if(!card||!panel)return;
    const root=document.documentElement;
    root.dataset.templateMealType=mealType;
    root.dataset.templateAnchorTop=String(card.getBoundingClientRect().top);
    root.dataset.templateLayoutHold="true";
    root.style.setProperty("--template-layout-hold",`${panel.getBoundingClientRect().height}px`);
  }
  return <form action={useMealTemplate} onSubmit={rememberAnchor}>
    <input type="hidden" name="creationRequestId" value={requestId}/>
    <input type="hidden" name="date" value={date}/>
    <input type="hidden" name="mealType" value={mealType}/>
    <input type="hidden" name="templateId" value={templateId}/>
    <SubmitButton className="primary template-use-button" pendingLabel="使用中…" formAction={useMealTemplate}>このテンプレートを使う</SubmitButton>
  </form>;
}
