// The courts' handlers, by kind (docs/PLANO.md 4.5). Declared in kinds.ts.
import { PermanentError, type Handler } from "../../../infra/worker/types.ts";
import { amountHandler, indicesHandler, pathsHandler } from "./amounts.ts";
import { briefHandler } from "./brief.ts";
import { calendarHandler } from "./calendar.ts";
import { captureHandler } from "./capture.ts";
import { countHandler } from "./counting.ts";
import { courseHandler } from "./course.ts";
import { historyHandler, lookupHandler, probeHandler } from "./djen-watch.ts";
import { outcomeHandler } from "./outcome.ts";
import { buildHandler, checkHandler } from "./package.ts";
import { readHandler } from "./reading.ts";
import { classHandler } from "./registro.ts";
import { xrayHandler } from "./xray.ts";
import { screenPlanHandler } from "./screen-planner.ts";
import { sessionLimitHandler } from "./sessions.ts";
import { signHandler } from "./signing.ts";

// The lane `browser` is taken only by the browser's process, which runs its own handlers (browser.ts, with Chromium and
// the court's private keys): the worker never takes one, and would refuse it if it did.
const browserOnly: Handler = async () => {
  throw new PermanentError("browser_lane_only");
};

// A package ready for days: the reminder is the database's own work, in the job's final transaction.
const waitReminder: Handler =
  async ({ job, log }) =>
  async (tx) => {
    const [row] = await tx<{ r: string }[]>`select worker.package_wait_remind(${job.key}::uuid) as r`;
    log("package_wait", { package: job.key, outcome: row?.r });
  };

export const handlers: Record<string, Handler> = {
  "filing.wait_reminder": waitReminder,
  "lawsuits.djen_probe": probeHandler,
  "lawsuits.read_course": courseHandler,
  "lawsuits.class_propose": classHandler,
  "lawsuits.djen_xray": xrayHandler,
  "lawsuits.hearing_brief": briefHandler,
  "ref.indices_fetch": indicesHandler,
  "lawsuits.amount_due": amountHandler,
  "lawsuits.judgment_paths": pathsHandler,
  "lawsuits.djen_history": historyHandler,
  "filing.lookup_djen": lookupHandler,
  "filing.browser_batch": browserOnly,
  "filing.login_check": browserOnly,
  "filing.mni_batch": browserOnly,
  "lawsuits.djen_capture": captureHandler,
  "lawsuits.publication_read": readHandler,
  "lawsuits.history_publication_read": readHandler,
  "lawsuits.deadline_count": countHandler,
  "lawsuits.session_limit": sessionLimitHandler,
  "filing.build_package": buildHandler,
  "filing.package_check": checkHandler,
  "filing.sign_package": signHandler,
  "lawsuits.calendar_sync": calendarHandler,
  "lawsuits.outcome_read": outcomeHandler,
  "filing.screen_plan": screenPlanHandler,
};
