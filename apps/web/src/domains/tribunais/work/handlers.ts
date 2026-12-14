// The courts' handlers, by kind (docs/PLANO.md 4.5). Declared in kinds.ts.
import type { Handler } from "../../../infra/worker/types.ts";
import { calendarHandler } from "./calendar.ts";
import { captureHandler } from "./capture.ts";
import { countHandler } from "./counting.ts";
import { outcomeHandler } from "./outcome.ts";
import { buildHandler, checkHandler } from "./package.ts";
import { readHandler } from "./reading.ts";
import { sessionLimitHandler } from "./sessions.ts";
import { signHandler } from "./signing.ts";

export const handlers: Record<string, Handler> = {
  "lawsuits.djen_capture": captureHandler,
  "lawsuits.publication_read": readHandler,
  "lawsuits.deadline_count": countHandler,
  "lawsuits.session_limit": sessionLimitHandler,
  "filing.build_package": buildHandler,
  "filing.package_check": checkHandler,
  "filing.sign_package": signHandler,
  "lawsuits.calendar_sync": calendarHandler,
  "lawsuits.outcome_read": outcomeHandler,
};
