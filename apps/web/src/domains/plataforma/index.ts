// The one door of the platform's domain (docs/PLANO.md 5.1): another domain, a page or a route imports only this.
export { bellSeen, dismissAnnouncement } from "./commands.ts";
export {
  readFrame,
  readMarks,
  readWaiting,
  readWorkerBeat,
  type Announcement,
  type AttentionRow,
  type BellRow,
  type Frame,
  type Marks,
} from "./queries.ts";
export { Waiting } from "./views/waiting.tsx";
export {
  WATCH_DATABASE_SECONDS,
  WATCH_SILENT_MINUTES,
  watchConditions,
  watchKey,
  watchPlatform,
  type WatchCondition,
  type WatchResult,
} from "./watch.ts";
