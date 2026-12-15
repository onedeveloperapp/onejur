// The one door of the team (docs/PLANO.md 5.1, F11): the people who work in the firm, the payroll and the hiring.
// Another domain, a page or a route imports only this; each part's exports are in door.<part>.ts.
export { refusal, t } from "./views/words.ts";
export * from "./door.pessoas.ts";
export * from "./door.vagas.ts";
