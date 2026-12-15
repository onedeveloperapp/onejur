// The browser's door of the tasks and the POPs (scripts/eslint/fronteiras.mjs): the islands a page draws, imported by
// that page alone, so a page that does not draw them never ships them. None reads or writes by itself: the page gives
// each its server actions and its words.
export { TaskBoard, type BoardCardWords } from "./views/task-board.tsx";
export { TaskPanel, type TaskPanelActions, type TaskPanelWords } from "./views/task-panel.tsx";
export {
  NewTaskButton,
  NewTaskPanel,
  type NewTaskActions,
  type NewTaskOrigin,
  type NewTaskWords,
} from "./views/task-new.tsx";
export { Pops, type PopsActions, type PopsWords } from "./views/pops.tsx";
export { ApplyPopToCase, PopProposalBox, ResponsibleSelect } from "./views/pop-proposal.tsx";
export { ColumnsButton } from "./views/columns.tsx";
