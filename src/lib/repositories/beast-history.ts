import "server-only";
import { withReadOnlyDb } from "@/lib/db";
import { RECORDED_DATES_SQL, streakEndingAt, type BeastTotals } from "@/lib/repositories/beast";

type AchievementSnapshot = {
  proteinTarget: number;
  fatTarget: number;
  carbsTarget: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
};

export function getBeastHistory(userId: string, date: string, weekEnd: string) {
  return withReadOnlyDb(async sql => {
    const [[totals], recordRows, achievementRows, [achievement]] = await Promise.all([
      sql<BeastTotals[]>`
        select coalesce(sum(protein_g), 0)::float8 "proteinG",
               coalesce(sum(fat_g), 0)::float8 "fatG",
               coalesce(sum(carbs_g), 0)::float8 "carbsG"
        from meal_items where user_id = ${userId} and eaten_on = ${date}`,
      sql.unsafe<{ date: string }[]>(RECORDED_DATES_SQL, [userId, weekEnd]),
      sql<{ date: string }[]>`
        select achieved_on::text date from beast_achievements
        where user_id = ${userId} and achieved_on <= ${weekEnd}`,
      sql<AchievementSnapshot[]>`
        select protein_target::float8 "proteinTarget", fat_target::float8 "fatTarget",
               carbs_target::float8 "carbsTarget", protein_total::float8 "proteinG",
               fat_total::float8 "fatG", carbs_total::float8 "carbsG"
        from beast_achievements where user_id = ${userId} and achieved_on = ${date}`,
    ]);

    const recordedDates = new Set(recordRows.map(row => row.date));
    const achievedDates = new Set(achievementRows.map(row => row.date));
    return {
      totals,
      achievement: achievement ?? null,
      recordedDates,
      achievedDates,
      recorded: recordedDates.has(date),
      totalRecordDays: recordRows.filter(row => row.date <= date).length,
      recordStreak: streakEndingAt(recordedDates, date),
      pfcStreak: streakEndingAt(achievedDates, date),
    };
  });
}
