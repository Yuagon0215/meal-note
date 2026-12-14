"use client";

import { useState } from "react";
import { useVisualContraction } from "@/components/use-visual-contraction";

export function TemplateSection({ count,children }:{ count:number;children:React.ReactNode }){
  const [open,setOpen]=useState(false);
  const preserveContraction=useVisualContraction();
  return <section className="shortcut-panel template-shortcut">
    <button
      type="button"
      className="template-section-trigger"
      aria-expanded={open}
      onClick={event=>{if(open)preserveContraction(event.currentTarget.closest(".template-shortcut"));setOpen(value=>!value)}}
    >
      <span>テンプレート</span>
      <span className="template-section-meta"><span>{count}件</span><span className="template-chevron" aria-hidden="true">{open?"▲":"▼"}</span></span>
    </button>
    {open&&<div className="template-choice-list">{children}</div>}
  </section>;
}
