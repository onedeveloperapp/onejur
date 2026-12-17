// The browser's door of the marketing domain (scripts/eslint/fronteiras.mjs): the islands a page draws, imported by
// that page alone, so a page that does not draw them never ships them. None reads or writes by itself: the page gives
// each its server actions and its words.
export {
  CostChannelChoice,
  CostChannelsPanel,
  type CostChannelKey,
  type CostChannelSet,
  type CostChoiceItem,
} from "./views/cost-channels.tsx";
export { ContentBoard, type ContentTile, type ContentTurn } from "./views/content-board.tsx";
export { ContentPieceGone, ContentPiecePanel, type PieceActions } from "./views/content-piece-panel.tsx";
export { ContentRequestPanel, type ContentRequest } from "./views/content-request-panel.tsx";
export { ContentSettingsPanel, type ContentSettingsSave } from "./views/content-settings-panel.tsx";
export { FunnelBoard, type FunnelBoardActions } from "./views/funnel-board.tsx";
export { FunnelCardPanel, type FunnelPanelActions, type FunnelPanelTask } from "./views/funnel-card-panel.tsx";
export { FunnelStagesPanel, type StagesSave, type StagesSaved } from "./views/funnel-stages-panel.tsx";
export { MonthSelect } from "./views/month-select.tsx";
export { MarketingTermPanel } from "./views/marketing-term-panel.tsx";
export { RemarketingRulePanel, type RuleSave } from "./views/remarketing-rule-panel.tsx";
export { SegmentExportPanel } from "./views/segment-export-panel.tsx";
export { SegmentPanel, type SegmentSave } from "./views/segment-panel.tsx";
export { SiteArticlePanel } from "./views/site-article-panel.tsx";
export { SiteBuildForm, SiteDiagnosisForm, SiteDomainForm, SiteTopicAsk, type SiteStart } from "./views/site-forms.tsx";
export { SiteMemberForm, type SiteMemberSave } from "./views/site-member-form.tsx";
export { StateSelect } from "./views/state-select.tsx";
export { SitePagePanel, type SitePageActions } from "./views/site-page-panel.tsx";
