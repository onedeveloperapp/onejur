// The one door of the marketing domain (docs/PLANO.md 5.1, F12): another domain, a page or a route imports only this.
// The islands are the browser's door (client.ts).
export {
  acceptMarketingTerm,
  answerFunnelSuggestion,
  archiveSegment,
  exportSegment,
  loseFunnelCard,
  moveFunnelCard,
  restartRemarketing,
  restoreSegment,
  saveFunnelStages,
  saveRemarketingRule,
  saveSegment,
  setFunnelValue,
  stopRemarketing,
  undoFunnelMove,
  undoRemarketingLoss,
} from "./commands.ts";
export {
  countSegment,
  readConversationFunnel,
  readFunnelBoard,
  readFunnelCard,
  readRemarketing,
  readSegments,
} from "./queries.ts";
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
export {
  lineWords as remarketingLineWords,
  remarketingAddressOf,
  remarketingHref,
  remarketingLine,
  ruleOfStage,
  stepsWords,
  amountWords,
  type RemarketingAddress,
} from "./views/remarketing.ts";
export {
  chosenColumns,
  filtersCount,
  filtersOf,
  segmentCells,
  segmentFileName,
  segmentsAddressOf,
  segmentsHref,
  type SegmentArea,
  type SegmentColumn,
  type SegmentFilters,
  type SegmentsAddress,
} from "./views/segments.ts";
export type {
  ConversationFunnelLine,
  FunnelBoardRead,
  FunnelCardRead,
  FunnelCardView,
  FunnelOriginLine,
  FunnelReachRead,
  FunnelStage,
  RemarketingPageRead,
  RemarketingStageRead,
  RemarketingView,
  SegmentExportRead,
  SegmentRead,
  SegmentsPageRead,
} from "./views/types.ts";
export {
  has as marketingHas,
  islandWords as marketingIslandWords,
  refusal as marketingRefusal,
  t as marketingWords,
  template as marketingTemplate,
  type MarketingKey,
} from "./views/words.ts";
