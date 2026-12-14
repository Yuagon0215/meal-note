"use client";

import { useState } from "react";
import { removeMealTemplate } from "@/app/actions/templates";
import { SubmitButton } from "@/components/submit-button";

export function TemplateDeleteControl({ templateId,date,name,compact=false }:{ templateId:string;date:string;name:string;compact?:boolean }) {
  const [confirming,setConfirming]=useState(false);
  if(!confirming)return <button type="button" className={compact?"danger-button compact-danger":"danger-button"} onClick={()=>setConfirming(true)} aria-label={`${name}を削除`}>削除</button>;
  return <div className="delete-confirm template-delete-confirm" role="group" aria-label={`${name}の削除確認`}>
    <span><strong>このテンプレートを削除しますか？</strong><small>過去・現在の食事記録と食品辞書には影響しません。</small></span>
    <div><button type="button" className="text-button" onClick={()=>setConfirming(false)}>キャンセル</button><form action={removeMealTemplate}><input type="hidden" name="date" value={date}/><input type="hidden" name="templateId" value={templateId}/><SubmitButton className="danger-button" pendingLabel="削除中…">削除する</SubmitButton></form></div>
  </div>;
}
