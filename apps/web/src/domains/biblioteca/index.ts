// The one door of the library's domain (docs/PLANO.md 5.1): another domain, a page or a route imports only this.
export {
  answerModelImport,
  dismissModelImport,
  removeModel,
  requestModelImport,
  retireSource,
  saveModel,
  saveModelImport,
  saveSource,
} from "./commands.ts";
export {
  readLibrary,
  readModel,
  type FirmModel,
  type LibrarySource,
  type LibraryView,
  type ModelImport,
  type ModelText,
  type ModelsView,
  type PlatformModel,
} from "./queries.ts";
export {
  has as bibliotecaHas,
  refusal as bibliotecaRefusal,
  t as bibliotecaWords,
  type BibliotecaKey,
} from "./views/words.ts";
