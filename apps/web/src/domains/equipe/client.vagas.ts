// The browser door of the team's part "vagas" (docs/PLANO.md 5.1): the islands of the hiring's page and panels, never a
// read or a write of their own: the page gives them its server actions and the words they say.
export { AddCandidateForm, type AddCandidateActions, type AddCandidateWords } from "./views/vagas-adicionar.tsx";
export { CommentForm, MarkCorrect, MoveForm, type CandidateActWords } from "./views/vagas-candidato.tsx";
export { VacancyForm, type SaveVacancy, type VacancyFormInitial, type VacancyFormWords } from "./views/vagas-form.tsx";
export { VacancyLink } from "./views/vagas-link.tsx";
export { CandidatesBoard, type CandidateBoardCard, type CandidatesBoardWords } from "./views/vagas-quadro.tsx";
export { HIRING_LIMITS, RESUME_ACCEPT } from "./views/vagas-tipos.ts";
