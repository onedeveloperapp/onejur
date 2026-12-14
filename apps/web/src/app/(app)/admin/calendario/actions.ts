"use server";

// The operator's acts on a court's forensic calendar (parity TB-108, TB-A05): a day written, a day taken out with a
// confirmation, and the year marked as checked against the court's own act. admin refuses anyone who is not an
// operator at aal2; each act is kept in the trail.
import { revalidatePath } from "next/cache";
import { checkCalendarYear, removeCalendarDay, saveCalendarDay } from "../../../../domains/tribunais/index.ts";

export interface CalendarState {
  code: string | null;
  saved: boolean;
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function settled(done: { ok: boolean; code?: string }): CalendarState {
  if (!done.ok) return { code: done.code ?? "failed", saved: false };
  revalidatePath("/admin/calendario");
  revalidatePath("/admin/tribunais");
  return { code: null, saved: true };
}

export async function saveDayAction(court: string, _previous: CalendarState, form: FormData): Promise<CalendarState> {
  const day = text(form, "day");
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(day)) return { code: "day_invalid", saved: false };
  return settled(await saveCalendarDay({ court, day, kind: text(form, "kind"), label: text(form, "label") }));
}

export async function removeDayAction(id: string): Promise<{ code: string | null }> {
  return { code: settled(await removeCalendarDay({ id })).code };
}

export async function checkYearAction(
  court: string,
  year: number,
  _previous: CalendarState,
  form: FormData,
): Promise<CalendarState> {
  return settled(
    await checkCalendarYear({ court, year, sourceUrl: text(form, "source_url"), note: text(form, "note") }),
  );
}
