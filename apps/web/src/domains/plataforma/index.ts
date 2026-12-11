// The one door of the platform's domain (docs/PLANO.md 5.1): another domain, a page or a route imports only this.
export { bellSeen, dismissAnnouncement } from "./commands.ts";
export {
  readFrame,
  readMarks,
  readWaiting,
  type Announcement,
  type AttentionRow,
  type BellRow,
  type Frame,
  type Marks,
} from "./queries.ts";
export { Waiting } from "./views/waiting.tsx";
