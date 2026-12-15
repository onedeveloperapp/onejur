// The shapes of the hiring's reads (docs/PLANO.md F11; parity TR-067 to TR-073), as the api functions answer them, and
// the limits declared once: the zod schemas of the commands, the forms' maxLength and the columns' checks of 0133 say
// the same numbers (vagas-limites.test.ts holds them together). A plain module: the page, its islands and the commands
// read it.
export const BONDS = ["socio", "associado", "empregado", "estagiario", "prestador"] as const;
export type Bond = (typeof BONDS)[number];

export const VACANCY_STATUSES = ["draft", "open", "closed"] as const;
export type VacancyStatus = (typeof VACANCY_STATUSES)[number];

export const CANDIDATE_SOURCES = ["site", "whatsapp", "indicacao", "manual", "banco"] as const;
export type CandidateSource = (typeof CANDIDATE_SOURCES)[number];

export const MARK_STATES = ["met", "unmet", "unknown"] as const;
export type MarkState = (typeof MARK_STATES)[number];

export const READINGS = ["none", "waiting", "read", "failed"] as const;
export type Reading = (typeof READINGS)[number];

/** The limits of the hiring, the same in the forms, the commands and the columns (TR-A08). */
export const HIRING_LIMITS = {
  title: { min: 2, max: 120 },
  about: { max: 2000 },
  criterion: { min: 2, max: 160 },
  criteria: { max: 12 },
  interviewers: { max: 30 },
  name: { min: 2, max: 120 },
  email: { max: 254 },
  phone: { min: 10, max: 15 },
  comment: { min: 1, max: 4000 },
  reason: { min: 3, max: 300 },
  bankText: { min: 20, max: 600 },
  fileName: { max: 200 },
  fileBytes: { max: 10_485_760 },
} as const;

/** The types a résumé may be: a PDF or a Word document. */
export const RESUME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;
export const RESUME_ACCEPT =
  ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export interface VacancyCriterion {
  id: string;
  position: number;
  text: string;
  /** What the rule vaga-v1 found the criterion may not ask, or none. */
  factor: string | null;
  rule: string;
}

export interface VacancyRow {
  id: string;
  title: string;
  bond: Bond | null;
  cost_center_id: string | null;
  about: string | null;
  status: VacancyStatus;
  /** The public link's token while the vacancy is open. */
  token: string | null;
  rule_version: string | null;
  opened_at: Date | null;
  closed_at: Date | null;
  created_at: Date;
  criteria: VacancyCriterion[];
  interviewers: { id: string; name: string | null }[];
  /** On the board: not "não seguiu", not hired. */
  in_course: number;
  /** Of those, nobody moved for the days of hiring.stale_days. */
  waiting: number;
  hired: number;
  not_followed: number;
}

export interface CandidateCard {
  id: string;
  name: string;
  source: CandidateSource;
  stage: string;
  created_at: Date;
  moved_at: Date;
  reading: Reading;
  reading_code: string | null;
  not_followed: boolean;
  bank: boolean;
  comments: number;
  /** Each criterion's mark by its number; never a count of them. */
  marks: { position: number; state: MarkState; by_one: boolean }[];
}

export interface CandidateMark {
  id: string;
  position: number;
  criterion: string;
  state: MarkState;
  excerpt: string | null;
  by_one: boolean;
  reason: string | null;
  at: string | null;
  by: string | null;
}

export interface CandidateDetail {
  id: string;
  vacancy_id: string | null;
  vacancy_title: string | null;
  vacancy_status: VacancyStatus | null;
  name: string;
  email: string | null;
  phone: string | null;
  source: CandidateSource;
  stage: string;
  created_at: Date;
  moved_at: Date;
  reading: Reading;
  reading_code: string | null;
  read_at: Date | null;
  resume_file_id: string | null;
  resume_name: string | null;
  resume_mime: string | null;
  bank_agreed_at: Date | null;
  bank_text: string | null;
  bank_left_at: Date | null;
  not_followed_at: Date | null;
  marks: CandidateMark[];
  comments: { id: string; body: string; at: string; author: string | null; mine: boolean }[];
  events: { kind: string; detail: Record<string, unknown>; at: string; actor: string; by: string | null }[];
}

export interface BankRow {
  id: string;
  name: string;
  agreed_at: Date;
  vacancy_title: string | null;
  resume: boolean;
}

export interface HiringChoices {
  people: { id: string; name: string }[];
  costCenters: { id: string; name: string }[];
}

export interface HiringSeen {
  /** Who manages the firm or is a partner: every vacancy, the talent bank, the writes. */
  manages: boolean;
  /** How many vacancies not closed the person interviews for. */
  interviews: number;
}

/** What a vacancy's public page shows: the firm in its brand, never the platform's. */
export interface VacancyPage {
  state: "open" | "closed" | "none";
  firm?: { name: string; color: string | null; logo: { bucket: string; path: string } | null };
  vacancy?: { title: string; about: string | null; bond: Bond | null };
}
