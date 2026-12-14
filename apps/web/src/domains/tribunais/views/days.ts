// A court's day as a person reads it. The database gives a day as "2099-03-24", a calendar day with no hour: it is
// written as it is, never passed through a clock (a day read as midnight UTC is the day before in Brasília).
const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;

/** "24/03/2099". */
export function courtDay(day: string): string {
  const [year, month, date] = day.slice(0, 10).split("-");
  return year && month && date ? `${date}/${month}/${year}` : day;
}

/** "terça, 24/03/2099". */
export function courtWeekday(day: string): string {
  const at = new Date(`${day.slice(0, 10)}T12:00:00Z`);
  const name = Number.isNaN(at.getTime()) ? null : WEEKDAYS[at.getUTCDay()];
  return name ? `${name}, ${courtDay(day)}` : courtDay(day);
}

/** Calendar days from `today` to `day` (both "YYYY-MM-DD"): 0 today, 1 tomorrow, -1 yesterday. */
export function daysBetween(today: string, day: string): number {
  return Math.round(
    (Date.parse(`${day.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today.slice(0, 10)}T00:00:00Z`)) / 86_400_000,
  );
}
