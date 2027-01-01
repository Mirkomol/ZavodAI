const DAY_MS = 86_400_000;

/** Zavod mintaqasidagi bugungi sana, YYYY-MM-DD. Server UTC'da ishlasa ham kun töğri chiqadi. */
export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" }).format(now);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** `from` dan `to` gacha kunlar. `to` ötib ketgan bölsa manfiy. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}
