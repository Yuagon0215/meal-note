import Link from "next/link";
import { calendarDays, displayMonth, nextMonth, previousMonth } from "@/lib/date";

const weekdays = ["日", "月", "火", "水", "木", "金", "土"];

export function MonthCalendar({ month, today, selectedDate, recordedDates,achievedDates }: { month: string; today: string; selectedDate?: string; recordedDates: Set<string>;achievedDates:Set<string> }) {
  return <section className="calendar-card" aria-labelledby="calendar-title">
    <header className="calendar-header">
      <Link className="calendar-arrow" href={`/calendar?month=${previousMonth(month)}${selectedDate ? `&selected=${selectedDate}` : ""}`} aria-label="前の月">←</Link>
      <div><p className="eyebrow">CALENDAR</p><h1 id="calendar-title">{displayMonth(month)}</h1></div>
      <Link className="calendar-arrow" href={`/calendar?month=${nextMonth(month)}${selectedDate ? `&selected=${selectedDate}` : ""}`} aria-label="次の月">→</Link>
    </header>
    <div className="calendar-weekdays" aria-hidden="true">{weekdays.map((day) => <span key={day}>{day}</span>)}</div>
    <div className="calendar-grid" role="grid" aria-label={`${displayMonth(month)}の日付`}>
      {calendarDays(month).map((cell) => {
        const isToday = cell.date === today;
        const isSelected = cell.date === selectedDate;
        const hasRecord = recordedDates.has(cell.date);
        const achieved=achievedDates.has(cell.date);
        const label = `${cell.date}${isToday ? " 今日" : ""}${isSelected ? " 選択中" : ""}${hasRecord ? " 記録あり" : ""}${achieved?" PFC目標達成":""}`;
        return <Link key={cell.date} href={`/day/${cell.date}`} role="gridcell" aria-label={label} aria-current={isSelected ? "date" : undefined}
          className={`calendar-day${cell.inMonth ? "" : " outside"}${isToday ? " today" : ""}${isSelected ? " selected" : ""}`}>
          <span>{cell.day}</span>{isSelected ? <small>選択中</small> : isToday ? <small>TODAY</small> : null}{hasRecord && <i aria-hidden="true" />}{achieved&&<b className="beast-day-mark" aria-hidden="true">✓</b>}
        </Link>;
      })}
    </div>
    <div className="calendar-legend"><span><i className="record-dot" />記録あり</span><Link href="/day/today">今日へ</Link></div>
  </section>;
}
