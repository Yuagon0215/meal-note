"use client";

import { useLayoutEffect } from "react";

export function TemplateApplyAnchor({renderId}:{renderId:string}){
  useLayoutEffect(()=>{
    const root=document.documentElement;
    const mealType=root.dataset.templateMealType;
    const anchorTop=Number(root.dataset.templateAnchorTop);
    if(!mealType||!Number.isFinite(anchorTop))return;
    let frame=0;
    const correct=()=>{
      const card=document.querySelector<HTMLElement>(`[data-meal-type="${CSS.escape(mealType)}"]`);
      if(!card)return;
      const delta=card.getBoundingClientRect().top-anchorTop;
      if(Math.abs(delta)>1)window.scrollBy(0,delta);
    };
    const schedule=()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(correct);
    };
    const mutations=new MutationObserver(schedule);
    mutations.observe(document.querySelector(".page-wrap")??document.body,{childList:true,subtree:true,characterData:true});
    const resize=new ResizeObserver(schedule);
    resize.observe(document.querySelector(".page-wrap")??document.body);
    schedule();
    const stop=()=>{
      cancelAnimationFrame(frame);
      mutations.disconnect();
      resize.disconnect();
      window.removeEventListener("pointerdown",finish,true);
      window.removeEventListener("keydown",finish,true);
      window.removeEventListener("wheel",finish,true);
    };
    const finish=()=>{
      stop();
      delete root.dataset.templateMealType;
      delete root.dataset.templateAnchorTop;
    };
    window.addEventListener("pointerdown",finish,true);
    window.addEventListener("keydown",finish,true);
    window.addEventListener("wheel",finish,true);
    return stop;
  },[renderId]);
  return null;
}
