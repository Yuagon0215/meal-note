import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { displayDate, isFutureDate, isIsoDate, nextDay, previousDay, todayInAppTimeZone } from "@/lib/date";
import { copyYesterdayMeal, editMealTemplate, saveMealTemplate } from "@/app/actions/templates";
import { MealItemRow } from "@/components/meal-item-row";
import { MealSectionIcon } from "@/components/meal-section-icon";
import { formatMacro, roundCalories } from "@/lib/nutrition";
import { MEAL_TYPES, type MealType } from "@/types/domain";
import { getDailyPageBundle } from "@/lib/repositories/daily-bundle";
import { deleteDailyWeight, saveDailyWeight } from "@/app/actions/daily";
import { MealPhotoEditor } from "@/components/meal-photo-editor";
import { SubmitButton } from "@/components/submit-button";
import { NavigationPrefetch } from "@/components/navigation-prefetch";
import { MealAddDetails } from "@/components/meal-add-details";
import { DailyRollover } from "@/components/daily-rollover";
import { APP_TIME_ZONE } from "@/lib/config";
import { randomUUID } from "node:crypto";
import { TemplateDeleteControl } from "@/components/template-delete-control";
import { TemplateApplyForm } from "@/components/template-apply-form";
import { TemplateApplyAnchor } from "@/components/template-apply-anchor";
import { TemplateSection } from "@/components/template-section";
import { getBeastDayState, getBeastSettings } from "@/lib/repositories/beast";
import { BeastAchievementNotice } from "@/components/beast-achievement-notice";

export const runtime = "nodejs";
const labels: Record<MealType, string> = { breakfast: "朝", lunch: "昼", dinner: "夜", supplement: "サプリ", other: "その他" };
export default async function DayPage({ params, searchParams }: { params: Promise<{ date: string }>; searchParams: Promise<{ error?: string; notice?:string; context?: string }> }) {
  const user = await requireUser();
  const { date } = await params;
  if (date === "today") redirect(`/day/${todayInAppTimeZone()}?context=today`);
  if (!isIsoDate(date)) notFound();
  const { error, notice, context } = await searchParams;
  const today = todayInAppTimeZone();
  const [{ items, previousItems, foods, templates, photos, dailyWeight }, pastBeast] = await Promise.all([
    getDailyPageBundle(user.id, date, previousDay(date)),
    date < today ? getBeastSettings(user.id) : null,
  ]);
  const beast = date===today?await getBeastDayState(user.id,date,"notification"):null;
  const future = isFutureDate(date);
  const previousDate = previousDay(date);
  const nextDate = nextDay(date);
  const total = items.reduce((a, i) => ({ calories: a.calories + i.calories, proteinG: a.proteinG + i.proteinG, fatG: a.fatG + i.fatG, carbsG: a.carbsG + i.carbsG }), { calories: 0, proteinG: 0, fatG: 0, carbsG: 0 });
  return <div className="page-wrap">
    <TemplateApplyAnchor renderId={randomUUID()} />
    <DailyRollover date={date} todayAtRender={today} timeZone={APP_TIME_ZONE} explicitTodayContext={context === "today"} />
    <NavigationPrefetch routes={[`/calendar?month=${date.slice(0, 7)}&selected=${date}`, `/day/${date}/summary`, `/day/${previousDate}`, `/day/${nextDate}`]} />
    <nav className="date-navigation" aria-label="日付移動">
      <Link href={`/day/${previousDate}`} prefetch aria-label="前日へ">← <span>前日</span></Link>
      <Link href={`/calendar?month=${date.slice(0, 7)}&selected=${date}`} className="calendar-link" aria-label="カレンダーで日付を選ぶ">▦ カレンダー</Link>
      <Link href={`/day/${nextDate}`} prefetch aria-label="翌日へ"><span>翌日</span> →</Link>
    </nav>
    <section className="day-heading"><div><p className="eyebrow">DAILY LOG</p><h1>{displayDate(date)}</h1><Link className="summary-link" href={`/day/${date}/summary`}>1日まとめ →</Link></div><div className="total-pill"><span>TOTAL</span><strong>{roundCalories(total.calories)} kcal</strong></div></section>
    {pastBeast?.enabled && (
      <Link className="summary-link beast-day-history-link" href={`/beast/${date}`} prefetch={false}>この日のBeast Dashboard →</Link>
    )}
    {error && <p className="error" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {beast?.showNotification&&<BeastAchievementNotice/>}
    {future && <p className="future-notice" role="status">未来日は閲覧のみです。食べたものは当日以降に記録できます。</p>}
    {!future && items.length === 0 && <div className="empty-day"><strong>この日の記録はまだありません。</strong><span>食事区分から食品を追加できます。</span></div>}
    <section className="macro-grid" aria-label="1日の栄養合計">
      <div><span>Protein</span><strong>{formatMacro(total.proteinG)}<small>g</small></strong></div><div><span>Fat</span><strong>{formatMacro(total.fatG)}<small>g</small></strong></div><div><span>Carbs</span><strong>{formatMacro(total.carbsG)}<small>g</small></strong></div>
    </section>
    <section className="weight-card" aria-labelledby="daily-weight-heading">
      <div><p className="eyebrow">BODY WEIGHT</p><h2 id="daily-weight-heading">体重</h2>{dailyWeight && <strong>{dailyWeight.weightKg}<small> kg</small></strong>}</div>
      {!future ? <div className="weight-actions"><form action={saveDailyWeight}><input type="hidden" name="date" value={date} /><label htmlFor="weight-kg">体重 (kg)<input id="weight-kg" name="weightKg" type="number" min="20" max="500" step="0.01" defaultValue={dailyWeight?.weightKg ?? ""} placeholder="70.00" required /></label><SubmitButton className="small-button" pendingLabel="保存中…">{dailyWeight ? "更新" : "記録"}</SubmitButton></form>{dailyWeight && <form action={deleteDailyWeight}><input type="hidden" name="date" value={date} /><SubmitButton className="danger-button" pendingLabel="削除中…">削除</SubmitButton></form>}</div> : <span className="readonly-label">未来日は記録できません</span>}
    </section>
    <div className="meal-sections">{MEAL_TYPES.map(type => <section className="meal-card" data-meal-type={type} key={type}>
      <header><h2><MealSectionIcon type={type} />{labels[type]}</h2><span>{items.filter(i => i.mealType === type).length}品</span></header>
      <MealPhotoEditor key={`${date}-${type}`} date={date} mealType={type} label={labels[type]} hasPhoto={photos.some(photo => photo.mealType === type)} editable={!future} />
      <div className="items">{items.filter(i => i.mealType === type).map(item => <MealItemRow key={item.id} item={item} editable={!future} />)}{!items.some(i => i.mealType === type) && <p className="empty">まだ記録がありません</p>}</div>
      {!future && <div className="meal-shortcuts">{previousItems.some(item => item.mealType === type) && <details className="shortcut-panel"><summary>昨日の{labels[type]}</summary><p className="copy-preview">{previousItems.filter(item => item.mealType === type).map(item => `${item.foodName} ${item.quantity}${item.unit}`).join(" / ")}</p><form action={copyYesterdayMeal}><input type="hidden" name="creationRequestId" value={randomUUID()} /><input type="hidden" name="date" value={date} /><input type="hidden" name="mealType" value={type} /><SubmitButton className="secondary" pendingLabel="コピー中…">昨日の{labels[type]}をコピー</SubmitButton></form></details>}{templates.length > 0 && <TemplateSection count={templates.length}>{templates.map(template => <article className="template-choice" key={template.id}><div className="template-choice-header"><strong>{template.name}</strong><TemplateDeleteControl compact templateId={template.id} date={date} name={template.name}/></div><p className="template-description">{template.items.map(item => `${item.foodName} ${item.quantity}${item.unit}`).join(" / ")}</p><div className="template-choice-actions"><TemplateApplyForm requestId={randomUUID()} date={date} mealType={type} templateId={template.id}/></div></article>)}</TemplateSection>}</div>}
      {!future && items.some(i => i.mealType === type) && <details><summary>この食事をテンプレート保存</summary><form action={saveMealTemplate} className="inline-fields"><input type="hidden" name="date" value={date} /><input type="hidden" name="mealType" value={type} /><label>名前<input name="name" maxLength={60} placeholder={`いつもの${labels[type]}`} required /></label><SubmitButton pendingLabel="保存中…">保存</SubmitButton></form></details>}
      {!future && <MealAddDetails date={date} mealType={type} foods={foods} itemCount={items.filter((item) => item.mealType === type).length} />}
    </section>)}</div>
    {templates.length > 0 && <section className="card template-manager"><h2>Meal templates</h2>{templates.map(template => <div key={template.id}><form action={editMealTemplate}><input type="hidden" name="date" value={date} /><input type="hidden" name="templateId" value={template.id} /><input name="name" defaultValue={template.name} maxLength={60} aria-label={`${template.name}の名前`} /><SubmitButton pendingLabel="更新中…">名前を更新</SubmitButton></form><Link href={`/templates/${template.id}`}>内容を編集</Link><TemplateDeleteControl templateId={template.id} date={date} name={template.name}/></div>)}</section>}
  </div>;
}
