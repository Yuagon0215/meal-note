export function dateKeyInTimeZone(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function shouldAdvanceTodayContext(input: {
  routeDate: string;
  todayAtRender: string;
  currentToday: string;
  explicitTodayContext: boolean;
  standaloneLaunch: boolean;
}): boolean {
  const todayContext = input.explicitTodayContext || input.standaloneLaunch || input.routeDate === input.todayAtRender;
  return todayContext && input.currentToday !== input.routeDate;
}

export function shouldRefreshTodayDashboard(renderedToday: string, currentToday: string): boolean {
  return renderedToday !== currentToday;
}
