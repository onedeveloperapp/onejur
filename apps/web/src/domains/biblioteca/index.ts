// The one door of the library's domain (docs/PLANO.md 5.1): another domain, a page or a route imports only this.
export {
  answerModelImport,
  dismissModelImport,
  removeModel,
  requestModelImport,
  retirePlatformModel,
  retirePlatformSource,
  retireSource,
  saveModel,
  saveModelImport,
  savePlatformModel,
  savePlatformSource,
  saveSource,
} from "./commands.ts";
export {
  readLibrary,
  readModel,
  readPlatformContent,
  type FirmModel,
  type LibrarySource,
  type LibraryView,
  type ModelImport,
  type ModelText,
  type ModelsView,
  type PlatformContent,
  type PlatformModel,
} from "./queries.ts";
export { usesInForce, usesWithout, type UseInForce, type UseLine } from "./views/uses.ts";
export {
  has as bibliotecaHas,
  refusal as bibliotecaRefusal,
  t as bibliotecaWords,
  type BibliotecaKey,
} from "./views/words.ts";
