import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { getEditableUserFood } from "@/lib/repositories/foods";
import { updateFood } from "@/app/actions/foods";
import { FoodForm } from "@/components/food-form";

export default async function EditFood({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const food = await getEditableUserFood(id, user.id);
  if (!food) notFound();
  const { error } = await searchParams;
  return <div className="narrow-page">
    <p className="eyebrow">MY FOOD</p>
    <h1>食品を編集</h1>
    <p className="muted">変更後も、過去の食事記録は保存時の数値を保ちます。</p>
    {error && <p className="error">{error}</p>}
    <FoodForm action={updateFood} food={food} submitLabel="変更を保存" />
    <Link className="small-button link-button" href={`/foods/organize?view=own&q=${encodeURIComponent(food.displayName)}`}>食品の整理</Link>
  </div>;
}
