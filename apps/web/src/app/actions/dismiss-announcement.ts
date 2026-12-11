"use server";

// Setting a notice of OneJur aside (parity OP-027), from the top of any page of the logged area.
import { dismissAnnouncement } from "../../domains/plataforma/index.ts";

export async function dismissAnnouncementAction(announcement: string): Promise<{ code: string | null }> {
  const done = await dismissAnnouncement({ announcement });
  return { code: done.ok ? null : done.code };
}
