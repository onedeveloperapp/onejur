"use server";

// Connecting the firm's Google calendar (parity TB-055): Google's consent address, with the state kept on the server.
import { startGoogleCalendar } from "../../../../../domains/tribunais/index.ts";

export async function connectCalendarAction(): Promise<{ code: string | null; url?: string }> {
  const r = await startGoogleCalendar();
  return r.ok ? { code: null, url: r.url } : { code: r.code };
}
