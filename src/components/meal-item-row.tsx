import { deleteMealItem, updateMealItem } from "@/app/actions/meals";
import { formatMacro, roundCalories } from "@/lib/nutrition";
import { SubmitButton } from "@/components/submit-button";

export function MealItemRow({ item, editable = true }: { item: { id: string; foodName: string; quantity: number; unit: string; calories: number; proteinG: number; fatG: number; carbsG: number }; editable?: boolean }) {
  return <article className="meal-item">
    <div><strong>{item.foodName}</strong><p>P {formatMacro(item.proteinG)} · F {formatMacro(item.fatG)} · C {formatMacro(item.carbsG)} · {roundCalories(item.calories)} kcal</p></div>
    {editable ? <div className="row-actions">
      <form action={updateMealItem}><input type="hidden" name="id" value={item.id} /><input className="quantity" name="quantity" type="number" min="0.01" step="0.01" defaultValue={item.quantity} aria-label={`${item.foodName}の量`} /><span>{item.unit}</span><SubmitButton className="small-button" pendingLabel="更新中…">更新</SubmitButton></form>
      <form action={deleteMealItem}><input type="hidden" name="id" value={item.id} /><SubmitButton className="danger-button" pendingLabel="削除中…" ariaLabel={`${item.foodName}を削除`}>削除</SubmitButton></form>
    </div> : <span className="readonly-label">閲覧のみ</span>}
  </article>;
}
