// The hue of each stage of the funnel, shared by the people's list, a person's page and the search at the top: the
// dot, the bar and the initials take it; the words keep the text colours.
import type { FunnelStage } from "../../../../domains/casos/index.ts";
import type { Tone } from "../../../../ui/tone.ts";

export const STAGE_TONE: Record<FunnelStage, Tone> = {
  client: "primary",
  lead: "info",
  unqualified: "neutral",
  contact: "neutral",
};
