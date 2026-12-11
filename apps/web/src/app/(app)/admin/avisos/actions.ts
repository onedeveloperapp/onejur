"use server";

// The operator writes, corrects and withdraws a notice to every firm (parity OP-027). The day and hour typed are of
// Brasília, which has kept one offset since 2019.
import { revalidatePath } from "next/cache";
import { saveAnnouncement, withdrawAnnouncement } from "../../../../domains/operador/index.ts";

export interface AnnouncementState {
  code: string | null;
  outcome: "published" | "saved" | null;
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** "2026-12-11T09:30", of Brasília, as an instant; "" is none; anything else is undefined. */
function instant(typed: string): string | null | undefined {
  if (typed === "") return null;
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u.test(typed) ? `${typed}:00-03:00` : undefined;
}

export async function saveAnnouncementAction(_previous: AnnouncementState, form: FormData): Promise<AnnouncementState> {
  const starts = instant(text(form, "starts"));
  const ends = instant(text(form, "ends"));
  if (starts === undefined) return { code: "starts_invalid", outcome: null };
  if (ends === undefined) return { code: "ends_invalid", outcome: null };
  const id = text(form, "announcement");
  const saved = await saveAnnouncement({
    announcement: id || null,
    title: text(form, "title"),
    body: text(form, "body"),
    level: text(form, "level"),
    link: text(form, "link"),
    starts,
    ends,
  });
  if (!saved.ok) return { code: saved.code, outcome: null };
  revalidatePath("/admin/avisos");
  return { code: null, outcome: id ? "saved" : "published" };
}

export async function withdrawAnnouncementAction(announcement: string): Promise<{ code: string | null }> {
  const done = await withdrawAnnouncement({ announcement });
  if (!done.ok) return { code: done.code };
  revalidatePath("/admin/avisos");
  return { code: null };
}
