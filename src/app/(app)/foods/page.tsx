import Link from "next/link";
import { requireUser } from "@/lib/auth/require-user";
import { listFoods } from "@/lib/repositories/foods";
import { customizeFood } from "@/app/actions/foods";
import { SubmitButton } from "@/components/submit-button";
import { formatMacro, roundCalories } from "@/lib/nutrition";
import { hasCompleteNutrition } from "@/types/domain";
import { FoodSwipeRow } from "@/components/food-organization-controls";

function value(value:number|null, formatter:(value:number)=>string): string { return value === null ? "—" : formatter(value); }
function sourceLabel(sourceType:string, isUser:boolean): string { return isUser ? "自分用" : sourceType === "MEXT" ? "文科省" : "開発fixture"; }

export const runtime = "nodejs";
export default async function FoodsPage({ searchParams }: { searchParams: Promise<{ q?: string; error?: string }> }) {
  const user = await requireUser();
  const { q = "", error } = await searchParams;
  const foods = await listFoods(user.id, q);
  return <div className="page-wrap">
    <section className="section-heading"><div><p className="eyebrow">FOOD DICTIONARY</p><h1>食品辞書</h1></div><div className="food-dictionary-links"><Link className="small-button link-button" href="/foods/organize">整理</Link><Link className="primary link-button" href="/foods/new">＋ 自分の食品</Link></div></section>
    {error && <p className="error">{error}</p>}
    <p className="muted">文科省の食品は「日本食品標準成分表（八訂）増補2023年」から引用・加工しています。</p>
    <form className="search"><input name="q" defaultValue={q} placeholder="食品名で検索" /><button className="small-button">検索</button></form>
    <div className="food-list">{foods.map(food => <FoodSwipeRow id={food.id} name={food.displayName} state="visible"
      own={food.ownerUserId === user.id} enabled={food.sourceType === "USER" || food.sourceType === "MEXT"} key={food.id}>
      <article className="food-row" data-food-id={food.id}>
      <div><div className="food-title"><strong>{food.displayName}</strong>{food.foodState && <span className="food-state">{food.foodState}</span>}<span className={food.ownerUserId ? "tag user" : "tag"}>{sourceLabel(food.sourceType, Boolean(food.ownerUserId))}</span></div><p>{food.basisQuantity}{food.basisUnit}あたり · P {value(food.proteinG,formatMacro)} / F {value(food.fatG,formatMacro)} / C {value(food.carbsG,formatMacro)} / {value(food.calories,(v)=>String(roundCalories(v)))} kcal</p>{food.officialName && <details className="source-detail"><summary>公式食品名</summary><small>{food.officialName} · 食品番号 {food.sourceCode}</small></details>}</div>
      <div className="food-row-actions">{food.ownerUserId ? <Link className="small-button link-button" href={`/foods/${food.id}`}>編集</Link> : hasCompleteNutrition(food) ? <form action={customizeFood}><input type="hidden" name="sourceFoodId" value={food.id} /><SubmitButton className="small-button" pendingLabel="作成中…">自分用に変更</SubmitButton></form> : <span className="unavailable" title="特殊値を含むため栄養計算には使用できません">栄養値未確定</span>}</div>
      </article>
    </FoodSwipeRow>)}</div>
  </div>;
}
