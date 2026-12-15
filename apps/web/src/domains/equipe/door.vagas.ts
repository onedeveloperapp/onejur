// The door of the team's part "vagas" (docs/PLANO.md F11; parity TR-067 to TR-073): the hiring (the vacancies, the
// candidates and the public page of a vacancy). Its reads and commands, their shapes and the words each island is
// given on the server. Re-exported by index.ts.
export {
  addCandidate,
  applyToVacancy,
  candidateNotFollowed,
  closeVacancy,
  commentCandidate,
  correctMark,
  leaveTalentBank,
  moveCandidate,
  publishVacancy,
  saveVacancy,
  startApplicationUpload,
  startResumeUpload,
} from "./commands.vagas.ts";
export { readCandidate, readHiring, readHiringSeen, readVacancyPage, type HiringRead } from "./queries.vagas.ts";
export {
  BONDS,
  HIRING_LIMITS,
  RESUME_ACCEPT,
  type BankRow,
  type Bond,
  type CandidateCard,
  type CandidateDetail,
  type CandidateMark,
  type HiringChoices,
  type HiringSeen,
  type MarkState,
  type Reading,
  type VacancyPage,
  type VacancyRow,
  type VacancyStatus,
} from "./views/vagas-tipos.ts";
export {
  addCandidateWords,
  vacancyBondWord,
  candidateActWords,
  candidatesBoardWords,
  eventWord,
  factorWords,
  markWord,
  readingCodeWord,
  readingWord,
  sourceWord,
  stageWord,
  vacancyFormWords,
  vacancyPageWords,
  vagasRefusal,
  vagasRefusals,
} from "./views/vagas-palavras.ts";
