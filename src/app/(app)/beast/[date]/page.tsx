import Link from "next/link";
import { redirect } from "next/navigation";
import { BeastDateNavigation, BeastHistoryNavigation } from "@/components/beast-history-navigation";
import { BeastFlame } from "@/components/beast-flame";
import { BeastPfcStatus } from "@/components/beast-pfc-status";
import { BeastProgress } from "@/components/beast-progress";
import { requireUser } from "@/lib/auth/require-user";
import { beastMessage } from "@/lib/beast-messages";
import { beastGapText, beastHistoryWeekEnd } from "@/lib/beast-view";
import { displayDate, isIsoDate, todayInAppTimeZone } from "@/lib/date";
import { formatMacro } from "@/lib/nutrition";
import { getBeastSettings } from "@/lib/repositories/beast";
import { getBeastHistory } from "@/lib/repositories/beast-history";

export const runtime = "nodejs";

export default async function BeastHistoryPage({ params, searchParams }: {
  params: Promise<{ date: string }>;
  searchParams: Promise<{ week?: string | string[] }>;
}) {
  const user = await requireUser();
  const { enabled } = await getBeastSettings(user.id);
  if (!enabled) redirect("/settings");

  const [{ date }, { week }] = await Promise.all([params, searchParams]);
  const today = todayInAppTimeZone();
  if (date === today) redirect("/beast");

  if (!isIsoDate(date) || date > today) {
    return (
      <div className="page-wrap beast-page">
        <h1>この日付は表示できません</h1>
        <p className="error" role="alert">
          {isIsoDate(date) ? "未来のダッシュボードは閲覧できません。" : "日付が正しくありません。"}
        </p>
        <Link href="/beast" className="summary-link" prefetch={false}>今日に戻る</Link>
      </div>
    );
  }

  const weekEnd = beastHistoryWeekEnd(date, today, week);
  const { totals, achievement, recorded, recordedDates, achievedDates, recordStreak, pfcStreak, totalRecordDays } =
    await getBeastHistory(user.id, date, weekEnd);
  const changedTotals = achievement && (
    totals.proteinG !== achievement.proteinG || totals.fatG !== achievement.fatG || totals.carbsG !== achievement.carbsG
  );
  const recordMessage = beastMessage(recordStreak, `${user.id}:${date}:record`);

  return (
    <div className="page-wrap beast-page beast-past-page">
      <header className="beast-dashboard-heading">
        <div>
          <p className="eyebrow">BEAST MODE · HISTORY</p>
          <h1>{displayDate(date)}</h1>
        </div>
        <Link href="/beast" className="beast-history-today" prefetch={false}>今日に戻る</Link>
      </header>
      <BeastDateNavigation date={date} today={today} weekEnd={weekEnd} />
      <section className="beast-focus-panel" aria-labelledby="beast-focus-title">
        <header>
          <p>DAILY FOCUS</p>
          <h2 id="beast-focus-title">{achievement ? "保存済み目標との比較" : "この日のPFC記録"}</h2>
        </header>
        {(!recorded || !achievement) && (
          <ul className="beast-history-states" aria-label="この日の記録状態">
            {!recorded && <li>食事記録なし</li>}
            {!achievement && <><li>目標データなし</li><li>達成記録なし</li></>}
          </ul>
        )}
        <div className="beast-progress-grid" aria-label="選択日の食事合計">
          <BeastProgress kind="protein" label="Protein" current={totals.proteinG} target={achievement?.proteinTarget ?? null} />
          <BeastProgress kind="fat" label="Fat" current={totals.fatG} target={achievement?.fatTarget ?? null} />
          <BeastProgress kind="carbs" label="Carbs" current={totals.carbsG} target={achievement?.carbsTarget ?? null} />
        </div>
        {achievement && <div className="beast-next-meal" aria-label="保存済み目標との差">
              <span>目標との差</span>
              <p>
                <b className="protein">{beastGapText("P", totals.proteinG, achievement.proteinTarget)}</b><i>·</i>
                <b className="fat">{beastGapText("F", totals.fatG, achievement.fatTarget)}</b><i>·</i>
                <b className="carbs">{beastGapText("C", totals.carbsG, achievement.carbsTarget)}</b>
              </p>
            </div>}
      </section>
      {achievement && (
        <aside className="beast-saved-achievement">
          <strong>PFC達成記録あり</strong>
          {changedTotals && <p>食事合計が達成時と異なります</p>}
          <details>
            <summary>達成時の内訳</summary>
            <p>目標　P {formatMacro(achievement.proteinTarget)}g · F {formatMacro(achievement.fatTarget)}g · C {formatMacro(achievement.carbsTarget)}g</p>
            <p>合計　P {formatMacro(achievement.proteinG)}g · F {formatMacro(achievement.fatG)}g · C {formatMacro(achievement.carbsG)}g</p>
          </details>
        </aside>
      )}
      <section className={`beast-streak-card${recordStreak ? " active" : ""}`} aria-labelledby="beast-streak-title">
        <BeastFlame days={recordStreak} />
        <div className="beast-streak-copy">
          <span>この日までの記録ストリーク</span>
          <div className="beast-streak-main">
            <h2 id="beast-streak-title"><b>{recordStreak}</b>日</h2>
            {recorded && <small>連続記録</small>}
          </div>
          <p className="beast-streak-message">{recordMessage}</p>
          <p className="beast-pfc-streak">
            <BeastPfcStatus historical date={date}
              protein={totals.proteinG} proteinTarget={achievement?.proteinTarget ?? 0}
              fat={totals.fatG} fatTarget={achievement?.fatTarget ?? 0}
              carbs={totals.carbsG} carbsTarget={achievement?.carbsTarget ?? 0} />
            PFC達成ストリーク：<b>{pfcStreak}日</b>
          </p>
          {recordStreak === 0 && <p className="beast-record-total">この日までの累計記録日数：<b>{totalRecordDays}日</b></p>}
          <details className="beast-history-disclosure">
            <summary>集計方法</summary>
            <p>選択日を終点に、記録ストリークは現在の食事履歴、PFC達成ストリークは保存済みの達成記録から数えます。</p>
          </details>
        </div>
      </section>
      <BeastHistoryNavigation date={date} today={today} weekEnd={weekEnd} recordedDates={recordedDates} achievedDates={achievedDates} />
      <Link href={`/day/${date}`} className="beast-history-daily" prefetch={false}>この日の食事を見る <span>DAILY LOG →</span></Link>
    </div>
  );
}
