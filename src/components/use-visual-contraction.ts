"use client";

import { useLayoutEffect,useRef } from "react";

type PendingContraction={ target:HTMLElement;beforeHeight:number;anchor:HTMLElement;anchorTop:number;existingHold:number };

export function useVisualContraction(){
  const pending=useRef<PendingContraction|null>(null);
  useLayoutEffect(()=>{
    const saved=pending.current;
    if(!saved)return;
    const root=document.documentElement;
    const contraction=Math.max(0,saved.beforeHeight-saved.target.getBoundingClientRect().height);
    root.style.setProperty("--template-layout-hold",`${Math.max(saved.existingHold,contraction)}px`);
    pending.current=null;
    requestAnimationFrame(()=>{
      requestAnimationFrame(()=>{
        if(!saved.anchor.isConnected)return;
        const delta=saved.anchor.getBoundingClientRect().top-saved.anchorTop;
        if(Math.abs(delta)>1)window.scrollBy(0,delta);
      });
    });
  });
  return (target:HTMLElement|null)=>{
    if(!target)return;
    const root=document.documentElement;
    const anchor=target.closest<HTMLElement>(".meal-card")??target;
    const existingHold=root.dataset.templateLayoutHold==="true"?Number.parseFloat(root.style.getPropertyValue("--template-layout-hold"))||0:0;
    const beforeHeight=target.getBoundingClientRect().height;
    pending.current={target,beforeHeight,anchor,anchorTop:anchor.getBoundingClientRect().top,existingHold};
    root.dataset.templateLayoutHold="true";
    root.style.setProperty("--template-layout-hold",`${Math.max(existingHold,beforeHeight)}px`);
  };
}
