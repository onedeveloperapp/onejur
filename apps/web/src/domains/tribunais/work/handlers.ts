// The courts' handlers, by kind (docs/PLANO.md 4.5). Declared in kinds.ts.
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";
import { calendarHandler } from "./calendar.ts";
import { captureHandler } from "./capture.ts";
import { countHandler } from "./counting.ts";
import { outcomeHandler } from "./outcome.ts";
import { buildHandler, checkHandler } from "./package.ts";
import { readHandler } from "./reading.ts";
import { screenPlanHandler } from "./screen-planner.ts";
import { sessionLimitHandler } from "./sessions.ts";
import { signHandler } from "./signing.ts";

// The lane `browser` is taken only by the browser's process, which runs its own handlers (browser.ts, with Chromium and
// the court's private keys): the worker never takes one, and would refuse it if it did.
const browserOnly: Handler = async () => {
  throw new PermanentError("browser_lane_only");
};

export const handlers: Record<string, Handler> = {
  "filing.browser_batch": browserOnly,
  "filing.login_check": browserOnly,
  "lawsuits.djen_capture": captureHandler,
  "lawsuits.publication_read": readHandler,
  "lawsuits.deadline_count": countHandler,
  "lawsuits.session_limit": sessionLimitHandler,
  "filing.build_package": buildHandler,
  "filing.package_check": checkHandler,
  "filing.sign_package": signHandler,
  "lawsuits.calendar_sync": calendarHandler,
  "lawsuits.outcome_read": outcomeHandler,
  "filing.screen_plan": screenPlanHandler,
};
