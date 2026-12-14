import "server-only";
import { cache } from "react";
import { withDb } from "@/lib/db";
import { beastMessage,beastMotion } from "@/lib/beast-messages";
import { previousDay } from "@/lib/date";

export type BeastSettings={enabled:boolean;proteinTarget:number;fatTarget:number;carbsTarget:number};
export type BeastTotals={proteinG:number;fatG:number;carbsG:number};
export type RecordStreakState={days:number;totalDays:number;recordedToday:boolean;endsOn:string|null};
export type BeastDayState={settings:BeastSettings;totals:BeastTotals;completed:boolean;showNotification:boolean;showCelebration:boolean;message:string;motion:"curl"|"squat"|"bench";currentStreak:number;previousStreak:number;achievedDates:string[];recordedDates:string[];recordStreak:RecordStreakState};

export const RECORDED_DATES_SQL=`select distinct eaten_on::text date from meal_items where user_id=$1 and eaten_on<=$2::date order by date desc`;

export const getBeastSettings = cache(async (userId: string): Promise<BeastSettings> => {
  const [settings] = await withDb(sql => sql<BeastSettings[]>`
    select beast_mode_enabled enabled, daily_protein_target::float8 "proteinTarget",
           daily_fat_target::float8 "fatTarget", daily_carbs_target::float8 "carbsTarget"
    from users where id = ${userId}`);
  return settings ?? { enabled: false, proteinTarget: 150, fatTarget: 60, carbsTarget: 250 };
});
export function saveBeastSettings(userId:string,v:BeastSettings){return withDb(sql=>sql`update users set beast_mode_enabled=${v.enabled},daily_protein_target=${v.proteinTarget},daily_fat_target=${v.fatTarget},daily_carbs_target=${v.carbsTarget},updated_at=now() where id=${userId}`)}

export function streakEndingAt(dates:Set<string>,date:string){let count=0,cursor=date;while(dates.has(cursor)){count++;cursor=previousDay(cursor)}return count}
export function recordStreakFromDates(recordedDates:string[],today:string):RecordStreakState{
  const dates=new Set(recordedDates);
  const recordedToday=dates.has(today);
  const endsOn=recordedToday?today:previousDay(today);
  const days=streakEndingAt(dates,endsOn);
  return{days,totalDays:dates.size,recordedToday,endsOn:days>0?endsOn:null};
}
export async function getBeastDayState(userId:string,date:string,claim:"none"|"notification"|"celebration"="none"):Promise<BeastDayState>{return withDb(async sql=>{
  const settingsRows=await sql<Array<{enabled:boolean;proteinTarget:number;fatTarget:number;carbsTarget:number}>>`select beast_mode_enabled enabled,daily_protein_target::float8 "proteinTarget",daily_fat_target::float8 "fatTarget",daily_carbs_target::float8 "carbsTarget" from users where id=${userId}`;
  const [settings]=settingsRows;
  const [totalsRows,recordDateRows]=await Promise.all([
    sql<Array<BeastTotals>>`select coalesce(sum(protein_g),0)::float8 "proteinG",coalesce(sum(fat_g),0)::float8 "fatG",coalesce(sum(carbs_g),0)::float8 "carbsG" from meal_items where user_id=${userId} and eaten_on=${date}`,
    settings?.enabled?sql.unsafe<Array<{date:string}>>(RECORDED_DATES_SQL,[userId,date]):Promise.resolve([]),
  ]);
  const [totals]=totalsRows;
  const recordedDates=recordDateRows.map(row=>row.date);
  const recordStreak=recordStreakFromDates(recordedDates,date);
  const completed=!!settings?.enabled&&totals.proteinG>=settings.proteinTarget&&totals.fatG>=settings.fatTarget&&totals.carbsG>=settings.carbsTarget;
  if(completed)await sql`insert into beast_achievements(user_id,achieved_on,protein_target,fat_target,carbs_target,protein_total,fat_total,carbs_total,message_key,motion) values(${userId},${date},${settings.proteinTarget},${settings.fatTarget},${settings.carbsTarget},${totals.proteinG},${totals.fatG},${totals.carbsG},${beastMessage(1,`${userId}:${date}`)},${beastMotion(`${userId}:${date}`)}) on conflict(user_id,achieved_on) do nothing`;
  const dates=(await sql<Array<{date:string}>>`select achieved_on::text date from beast_achievements where user_id=${userId} and achieved_on<=${date}::date order by achieved_on desc limit 366`).map(r=>r.date);const set=new Set(dates);const currentStreak=completed?streakEndingAt(set,date):0;const previousStreak=completed?currentStreak:streakEndingAt(set,previousDay(date));
  if(completed)await sql`update beast_achievements set message_key=${beastMessage(currentStreak,`${userId}:${date}`)} where user_id=${userId} and achieved_on=${date}`;
  let showNotification=false,showCelebration=false;
  if(completed&&claim==="notification")showNotification=(await sql`update beast_achievements set notification_shown_at=now() where user_id=${userId} and achieved_on=${date} and notification_shown_at is null returning id`).length>0;
  if(completed&&claim==="celebration")showCelebration=(await sql`update beast_achievements set celebration_seen_at=now() where user_id=${userId} and achieved_on=${date} and celebration_seen_at is null returning id`).length>0;
  const [achievement]=await sql<Array<{motion:"curl"|"squat"|"bench";message:string}>>`select motion,message_key message from beast_achievements where user_id=${userId} and achieved_on=${date}`;
  return{settings:settings??{enabled:false,proteinTarget:150,fatTarget:60,carbsTarget:250},totals,completed,showNotification,showCelebration,message:achievement?.message??beastMessage(0,`${userId}:${date}`),motion:achievement?.motion??beastMotion(`${userId}:${date}`),currentStreak,previousStreak,achievedDates:dates,recordedDates,recordStreak};
})}
export async function getBeastAchievementDatesForMonth(userId:string,month:string){const rows=await withDb(sql=>sql<Array<{date:string}>>`select achieved_on::text date from beast_achievements where user_id=${userId} and achieved_on>=${month+"-01"}::date and achieved_on<(${month+"-01"}::date+interval '1 month')`);return new Set(rows.map(r=>r.date))}
