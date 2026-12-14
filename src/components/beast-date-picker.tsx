"use client";

import type { FormEvent } from "react";
import { useRouter } from "next/navigation";

export function BeastDatePicker({ date, today, min }: { date: string; today: string; min: string }) {
  const router = useRouter();

  function selectDate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selected = new FormData(event.currentTarget).get("date");
    if (typeof selected !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(selected) || selected < min || selected > today) return;
    if (selected === date) return;
    router.push(selected === today ? "/beast" : `/beast/${selected}`);
  }

  return (
    <form className="beast-date-picker" onSubmit={selectDate}>
      <label>日付を選ぶ<input name="date" type="date" required min={min} max={today} defaultValue={date} /></label>
      <button type="submit" className="small-button">表示</button>
    </form>
  );
}
