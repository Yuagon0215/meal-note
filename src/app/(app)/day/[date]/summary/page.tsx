import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MealPhotoEditor } from "@/components/meal-photo-editor";
import { requireUser } from "@/lib/auth/require-user";
import { buildDailySummary } from "@/lib/daily-summary";
import { displayDate, isIsoDate, todayInAppTimeZone } from "@/lib/date";
import { formatMacro, roundCalories } from "@/lib/nutrition";
import { getDailySummaryBundle } from "@/lib/repositories/daily-bundle";
import { MEAL_TYPES, type MealType } from "@/types/domain";

export const runtime = "nodejs";
const labels: Record<MealType, string> = { breakfast: "朝", lunch: "昼", dinner: "夜", supplement: "サプリ", other: "その他" };

export default async function DailySummaryPage({ params }: { params: Promise<{ date: string }> }) {
  const user = await requireUser();
  const { date } = await params;
  if (date === "today") redirect(`/day/${todayInAppTimeZone()}/summary`);
  if (!isIsoDate(date)) notFound();
  const { items, photos, dailyWeight: weight } = await getDailySummaryBundle(user.id, date);
  const { groups, total } = buildDailySummary(items);
  const empty = items.length === 0 && photos.length === 0 && !weight;

  return <div className="page-wrap summary-page">
    <nav className="summary-back"><Link href={`/day/${date}`} aria-label={`${displayDate(date)}の編集画面へ戻る`}>← 記録・編集へ戻る</Link></nav>
    <header className="summary-heading">
      <div><p className="eyebrow">DAILY SUMMARY</p><h1>{displayDate(date)}</h1></div>
      <div className="summary-weight"><span>WEIGHT</span><strong>{weight ? `${weight.weightKg} kg` : "未記録"}</strong></div>
    </header>
    <section className="summary-total" aria-label="1日の栄養合計">
      <div><span>DAILY TOTAL</span><strong>{roundCalories(total.calories)} <small>kcal</small></strong></div>
      <dl><div><dt>Protein</dt><dd>{formatMacro(total.proteinG)} g</dd></div><div><dt>Fat</dt><dd>{formatMacro(total.fatG)} g</dd></div><div><dt>Carbohydrate</dt><dd>{formatMacro(total.carbsG)} g</dd></div></dl>
    </section>
    {empty && <div className="empty-day summary-empty"><strong>この日はまだ記録がありません。</strong><span>食事、写真、体重を記録するとここに表示されます。</span></div>}
    <div className="summary-meals">
      {MEAL_TYPES.map((type) => {
        const mealItems = groups[type];
        const hasPhoto = photos.some((photo) => photo.mealType === type);
        return <section className="summary-meal" key={type} aria-labelledby={`summary-${type}`}>
          <header><h2 id={`summary-${type}`}>{labels[type]}</h2><span>{mealItems.length}品{hasPhoto ? " · 写真あり" : ""}</span></header>
          {hasPhoto && <MealPhotoEditor date={date} mealType={type} label={labels[type]} hasPhoto editable={false} />}
          {mealItems.length ? <><div className="summary-table-wrap" tabIndex={0} aria-label={`${labels[type]}の栄養表`}>
            <table className="summary-table summary-desktop-table">
              <caption className="sr-only">{labels[type]}の食品と栄養値</caption>
              <thead><tr><th scope="col">食品</th><th scope="col">数量</th><th scope="col">単位</th><th scope="col">P (g)</th><th scope="col">F (g)</th><th scope="col">C (g)</th><th scope="col">kcal</th></tr></thead>
              <tbody>{mealItems.map((item) => <tr key={item.id}><th scope="row">{item.foodName}</th><td>{item.quantity}</td><td>{item.unit}</td><td>{formatMacro(item.proteinG)}</td><td>{formatMacro(item.fatG)}</td><td>{formatMacro(item.carbsG)}</td><td>{roundCalories(item.calories)}</td></tr>)}</tbody>
            </table>
          </div><div className="summary-mobile-list" role="list" aria-label={`${labels[type]}の食品と栄養値`}>
            {mealItems.map((item) => <article className="summary-mobile-row" role="listitem" key={item.id}>
              <div><strong>{item.foodName}</strong><span>{item.quantity}{item.unit}</span><b>{roundCalories(item.calories)} kcal</b></div>
              <p>P {formatMacro(item.proteinG)} <i>·</i> F {formatMacro(item.fatG)} <i>·</i> C {formatMacro(item.carbsG)}</p>
            </article>)}
          </div></> : <p className="summary-meal-empty">0品{hasPhoto ? " · 写真のみ" : ""}</p>}
        </section>;
      })}
    </div>
  </div>;
}
