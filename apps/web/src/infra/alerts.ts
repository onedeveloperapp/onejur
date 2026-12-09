// The app's failures (C21; docs/PLANO.md 4.5): each route or server action that fails is counted in ops.alerts, per
// window of 15 minutes, with its code and never its message, so a broken command stops being seen only by the person
// who acted. The worker looks at the rate on its tick and tells the operator.
import { asServer } from "./db.ts";

/** A failure's code: an SQLSTATE or a code of ours, else the error's class; never its message. */
export function failureKey(error: unknown): string {
  const raw = error as { code?: unknown; name?: unknown } | null;
  if (typeof raw?.code === "string" && /^[A-Za-z0-9_.-]{1,64}$/u.test(raw.code)) return raw.code;
  if (typeof raw?.name === "string" && /^[A-Za-z]{1,40}$/u.test(raw.name)) return raw.name;
  return "error";
}

export async function countFailure(where: string, error: unknown): Promise<void> {
  await asServer((tx) => tx`select private.alert_count('app_failure', ${where.slice(0, 200)}, ${failureKey(error)})`);
}
