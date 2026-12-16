// The one door of the marketing domain (docs/PLANO.md 5.1, F12): another domain, a page or a route imports only this.
// The islands are the browser's door (client.ts).
export {
  answerFunnelSuggestion,
  loseFunnelCard,
  moveFunnelCard,
  saveFunnelStages,
  setFunnelValue,
  undoFunnelMove,
} from "./commands.ts";
export { readConversationFunnel, readFunnelBoard, readFunnelCard } from "./queries.ts";
export {
  FUNNEL_LIMITS,
  funnelAddressOf,
  funnelHref,
  LOST_COLUMN,
  monthName,
  reais,
  recentMonths,
  WON_COLUMN,
  type FunnelAddress,
} from "./views/funnel.ts";
export type {
  ConversationFunnelLine,
  FunnelBoardRead,
  FunnelCardRead,
  FunnelCardView,
  FunnelOriginLine,
  FunnelReachRead,
  FunnelStage,
} from "./views/types.ts";
export {
  has as marketingHas,
  islandWords as marketingIslandWords,
  refusal as marketingRefusal,
  t as marketingWords,
  template as marketingTemplate,
  type MarketingKey,
} from "./views/words.ts";
