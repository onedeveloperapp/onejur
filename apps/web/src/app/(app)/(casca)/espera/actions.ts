"use server";

// The person opened what waits for them: their bell's notices are no longer new.
import { bellSeen } from "../../../../domains/plataforma/index.ts";

export async function markBellSeen(): Promise<void> {
  await bellSeen({});
}
