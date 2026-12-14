import { saveFood } from "@/app/actions/foods";
import { FoodForm } from "@/components/food-form";
export default async function NewFood({ searchParams }: { searchParams: Promise<{ error?: string }> }) { const { error } = await searchParams; return <div className="narrow-page"><p className="eyebrow">MY FOOD</p><h1>自分の食品を登録</h1><p className="muted">商品ラベルの数値を、基準量あたりで入力してください。</p>{error && <p className="error">{error}</p>}<FoodForm action={saveFood} submitLabel="食品を登録" /></div>; }
