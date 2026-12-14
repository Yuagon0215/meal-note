import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { displayDate, todayInAppTimeZone } from "@/lib/date";
import { getBeastDayState } from "@/lib/repositories/beast";
import { BeastProgress } from "@/components/beast-progress";
import { BeastFlame } from "@/components/beast-flame";
import { BeastPfcStatus } from "@/components/beast-pfc-status";
import { BeastCelebration } from "@/components/beast-celebration";
import { BeastRollover } from "@/components/beast-rollover";
import { beastGapText } from "@/lib/beast-view";
import { BeastDateNavigation, BeastHistoryNavigation } from "@/components/beast-history-navigation";
import { beastMessage } from "@/lib/beast-messages";
import { APP_TIME_ZONE } from "@/lib/config";
import { formatMacro } from "@/lib/nutrition";

export const runtime = "nodejs";

const legacyCelebrationEnabled = false;

export default async function BeastPage() {
  const user = await requireUser();
  const today = todayInAppTimeZone();
  const state = await getBeastDayState(user.id, today, legacyCelebrationEnabled ? "celebration" : "none");
  if (!state.settings.enabled) redirect("/settings");

  const pfcStreak = state.completed ? state.currentStreak : state.previousStreak;
  const recordStreak = state.recordStreak;
  const recordMessage = beastMessage(recordStreak.days, `${user.id}:${today}:record`);
  const streakLabel = recordStreak.recordedToday ? "現在の記録ストリーク" : recordStreak.days ? "昨日までの記録ストリーク" : "記録ストリーク";
  const streakStatus = recordStreak.recordedToday ? "連続記録中" : recordStreak.days ? "今日も継続可能" : "ここからスタート";

  return <div className="page-wrap beast-page">
    <BeastRollover renderedToday={today} timeZone={APP_TIME_ZONE}/>
    {legacyCelebrationEnabled && state.showCelebration && (
      <BeastCelebration days={state.currentStreak} message={state.message} motion={state.motion}/>
    )}
    <header className="beast-dashboard-heading">
      <div><p className="eyebrow">BEAST MODE · {today.replaceAll("-", ".")}</p><h1>今日のPFC</h1><p>{state.completed?"今日の目標を達成しました。":"必要な栄養を、ひと目で。"}</p></div>
      <span className={`beast-status${state.completed?" complete":""}`}>{state.completed?"達成":"進行中"}</span>
    </header>
    <BeastDateNavigation date={today} today={today} weekEnd={today} />
    <section className="beast-focus-panel" aria-labelledby="beast-focus-title">
      <header><p>DAILY FOCUS</p><h2 id="beast-focus-title">{state.completed?"今日のPFC目標を達成！":"目標までの残り"}</h2></header>
      <div className="beast-progress-grid" aria-label="PFC進捗">
        <BeastProgress kind="protein" label="Protein" current={state.totals.proteinG} target={state.settings.proteinTarget}/>
        <BeastProgress kind="fat" label="Fat" current={state.totals.fatG} target={state.settings.fatTarget}/>
        <BeastProgress kind="carbs" label="Carbs" current={state.totals.carbsG} target={state.settings.carbsTarget}/>
      </div>
      <div className="beast-next-meal" aria-label="目標との差"><span>目標との差</span><p><b className="protein">{beastGapText("P",state.totals.proteinG,state.settings.proteinTarget)}</b><i>·</i><b className="fat">{beastGapText("F",state.totals.fatG,state.settings.fatTarget)}</b><i>·</i><b className="carbs">{beastGapText("C",state.totals.carbsG,state.settings.carbsTarget)}</b></p></div>
    </section>
    <section className={`beast-streak-card${recordStreak.days>0?" active":""}`} aria-labelledby="beast-streak-title">
      <BeastFlame days={recordStreak.days}/>
      <div className="beast-streak-copy">
        <span>{streakLabel}</span>
        <div className="beast-streak-main"><h2 id="beast-streak-title"><b>{recordStreak.days}</b>日</h2><small>{streakStatus}</small></div>
        <p className="beast-streak-message">{recordMessage}</p>
        <p className="beast-pfc-streak"><BeastPfcStatus date={today} protein={state.totals.proteinG} proteinTarget={state.settings.proteinTarget} fat={state.totals.fatG} fatTarget={state.settings.fatTarget} carbs={state.totals.carbsG} carbsTarget={state.settings.carbsTarget}/>PFC目標達成：<b>{pfcStreak}日連続</b></p>
        {recordStreak.days===0&&<p className="beast-record-total">これまでの累計記録日数：<b>{recordStreak.totalDays}日</b></p>}
      </div>
    </section>
    <BeastHistoryNavigation date={today} today={today} weekEnd={today} recordedDates={state.recordedDates} achievedDates={state.achievedDates} />
    <Link className="beast-target-link" href="/settings"><span>PFC目標</span><b>P {formatMacro(state.settings.proteinTarget)}g · F {formatMacro(state.settings.fatTarget)}g · C {formatMacro(state.settings.carbsTarget)}g</b><em>編集 ›</em></Link>
    <p className="sr-only">表示日：{displayDate(today)}</p>
  </div>;
}
