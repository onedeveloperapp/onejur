// What the render service (worker/render.ts) reads of the Artes, reached through src/infra/worker/render.ts as the
// court lane reaches its own: the job it takes, what it gives back, and the measures and theme it checks a job by. The
// types go as types alone, so the page's script (art-page.ts) never runs in the service's own process.
export type { ArtJob, ArtPainted } from "../views/art.ts";
export { ART_FORMATS, ART_RATIOS } from "../views/art-layout.ts";
export { artTheme } from "../views/art-theme.ts";
export type { ArtPageJob } from "./art-page.ts";
