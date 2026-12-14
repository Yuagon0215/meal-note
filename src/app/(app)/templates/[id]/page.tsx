import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { getMealTemplate } from "@/lib/repositories/meals";
import { initialFoodSuggestions } from "@/lib/repositories/foods";
import { FoodSearchPicker } from "@/components/food-search-picker";
import { SubmitButton } from "@/components/submit-button";
import { addTemplateFood, removeTemplateFood, updateTemplateFood } from "@/app/actions/templates";
import { availableUnits } from "@/lib/food-units";

export const runtime = "nodejs";

export default async function TemplatePage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{error?:string}>}){
  const user=await requireUser(); const {id}=await params; const {error}=await searchParams;
  const [template,foods]=await Promise.all([getMealTemplate(user.id,id),initialFoodSuggestions(user.id)]); if(!template)notFound();
  return <div className="page-wrap template-editor"><Link href="/day/today">← 今日へ戻る</Link><section className="day-heading"><div><p className="eyebrow">MEAL TEMPLATE</p><h1>{template.name}</h1></div></section>
    {error&&<p className="error" role="alert">{error}</p>}
    <section className="card"><h2>登録食品</h2>{template.items.length===0&&<p className="empty">食品がありません</p>}{template.items.map(item=>{const units=availableUnits(item.foodSnapshot);return <form action={updateTemplateFood} className="template-item-editor" key={item.id}><input type="hidden" name="itemId" value={item.id}/><strong>{item.foodName}</strong>{item.foodId===null&&<span className="badge">元食品削除済み</span>}<label>量<input name="quantity" aria-label={`${item.foodName}の量`} type="number" min="0.01" max="100000" step="0.01" defaultValue={item.quantity} required/></label><label>単位{units.length>1?<select name="unit" aria-label={`${item.foodName}の単位`} defaultValue={item.unit} required>{units.map(unit=><option key={unit} value={unit}>{unit}</option>)}</select>:<><span className="fixed-unit">{units[0]}</span><input type="hidden" name="unit" value={units[0]}/></>}</label><SubmitButton pendingLabel="更新中…" ariaLabel={`${item.foodName}を更新`}>更新</SubmitButton><SubmitButton formAction={removeTemplateFood} className="danger" pendingLabel="削除中…" ariaLabel={`${item.foodName}をテンプレートから削除`}>削除</SubmitButton></form>})}</section>
    <section className="card"><h2>食品を追加</h2>{foods.length?<form action={addTemplateFood} className="add-form"><input type="hidden" name="templateId" value={template.id}/><FoodSearchPicker initialFoods={foods} quantityInputId="template-quantity" unitInputId="template-unit"/><SubmitButton className="primary" pendingLabel="追加中…">テンプレートへ追加</SubmitButton></form>:<p className="empty">追加できる食品がありません</p>}</section>
  </div>;
}
