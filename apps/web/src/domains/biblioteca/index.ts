// The one door of the library's domain (docs/PLANO.md 5.1): another domain, a page or a route imports only this.
export { retireSource, saveSource } from "./commands.ts";
export { readLibrary, type LibrarySource, type LibraryView } from "./queries.ts";
export {
  has as bibliotecaHas,
  refusal as bibliotecaRefusal,
  t as bibliotecaWords,
  type BibliotecaKey,
} from "./views/words.ts";
