import Link from "next/link";
import { BeastDatePicker } from "@/components/beast-date-picker";
import { beastDateHref, beastWeekLink, EARLIEST_BEAST_DATE, recentBeastDays } from "@/lib/beast-view";
import { displayDate, nextDay, previousDay } from "@/lib/date";

function DateLink({ href, label, children }: { href: string | null; label?: string; children: React.ReactNode }) {
  return href
    ? <Link href={href} prefetch={false} aria-label={label}>{children}</Link>
    : <button type="button" disabled aria-label={label}>{children}</button>;
}

export function BeastDateNavigation({ date, today, weekEnd }: { date: string; today: string; weekEnd: string }) {
  const previous = date === EARLIEST_BEAST_DATE ? null : beastDateHref(previousDay(date), today, weekEnd);
  const next = date === today ? null : beastDateHref(nextDay(date), today, weekEnd);
  return (
    <nav className="beast-date-navigation" aria-label="ダッシュボードの日付移動">
      <DateLink href={previous} label="前日のダッシュボード">←</DateLink>
      <BeastDatePicker key={date} date={date} today={today} min={EARLIEST_BEAST_DATE} />
      <DateLink href={next} label="翌日のダッシュボード">→</DateLink>
    </nav>
  );
}

export function BeastHistoryNavigation({
  date, today, weekEnd, recordedDates, achievedDates,
}: {
  date: string;
  today: string;
  weekEnd: string;
  recordedDates: Iterable<string>;
  achievedDates: Iterable<string>;
}) {
  const days = recentBeastDays(today, achievedDates, weekEnd);
  const recorded = new Set(recordedDates);
  const achievedCount = days.filter(day => day.achieved).length;
  const shortDate = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8))}`;
  const isToday = date === today;
  return (
    <section className="beast-history" aria-labelledby="beast-history-title">
      <header>
        <h2 id="beast-history-title">{isToday ? "最近のPFC達成" : "PFC達成履歴"}</h2>
        <span>{isToday ? `直近7日：${achievedCount}日達成` : `${shortDate(days[0].date)}〜${shortDate(weekEnd)} · 達成 ${achievedCount}日`}</span>
      </header>
      <div>
        {days.map(day => {
          const status = day.achieved ? "PFC達成記録あり"
            : day.today ? "進行中"
            : recorded.has(day.date) ? "達成記録なし" : "食事記録なし";
          const mark = day.achieved ? "✓" : day.today ? "○" : recorded.has(day.date) ? "·" : "—";
          return (
            <Link key={day.date} href={beastDateHref(day.date, today, weekEnd)} prefetch={false}
              aria-current={date === day.date ? "date" : undefined}
              aria-label={`${displayDate(day.date)}${day.today ? "、今日" : ""}、${status}${day.date === date ? "、選択中" : ""}`}
              className={`beast-history-day${day.achieved ? " done" : ""}${day.today ? " today" : ""}`}>
              <small>{day.weekday}</small><b>{day.day}</b><i aria-hidden="true">{mark}</i>
            </Link>
          );
        })}
      </div>
      <nav className="beast-week-navigation" aria-label="履歴の表示期間">
        <DateLink href={beastWeekLink(date, today, weekEnd, -7)}>← 前の7日間</DateLink>
        <DateLink href={beastWeekLink(date, today, weekEnd, 7)}>次の7日間 →</DateLink>
      </nav>
      {isToday
        ? <p className="beast-history-caption">✓ 達成記録あり　· 達成記録なし　— 食事記録なし</p>
        : <details className="beast-history-disclosure">
            <summary>記号の見方</summary>
            <p>✓ 達成記録あり　· 食事記録のみ　— 食事記録なし</p>
          </details>}
    </section>
  );
}
