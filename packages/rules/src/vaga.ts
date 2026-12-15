/**
 * The firm's hiring (docs/PLANO.md F11; parity TR-067 to TR-070; ONE's packages/rules/src/hiring.ts, `vaga-v1`,
 * carried as it is): what a vacancy's criterion may not ask, and what OneJur read of a résumé.
 *
 * A firm's vacancy lists the criteria OneJur looks for in each candidate's résumé; a criterion is never about a reason
 * Lei nº 9.029/1995 forbids a hiring to turn on (art. 1º: sex, origin, race, colour, marital status, family situation,
 * disability, professional rehabilitation, age; art. 2º: pregnancy), a sensitive datum of the LGPD (art. 5º, II, and
 * art. 11: religion, political or union affiliation, health, sex life), how the person looks, or the résumé's photo,
 * which OneJur never reads. `protectedCriterion` reads the criterion's words and says the first such reason it finds,
 * with the words that showed it: the vacancy's panel asks the firm to take the criterion out while it is typed, and
 * the command checks again when it saves and when it publishes, keeping the rule's version. A vacancy that is
 * affirmative (for Black people, for people with a disability) says so in its text, never as a criterion OneJur
 * screens a résumé for, since the résumé is never read for it. It reads words, so it can miss a reason written in other
 * words, and the AI's own instructions forbid the same reasons; it never decides who is hired.
 *
 * The reading of a résumé (task `vaga.curriculo.leitura`) gives each criterion as met, not met or not informed, with
 * the excerpt that says it; never a score nor an order: only a person moves a candidate. Pure.
 */
export const HIRING_RULE_VERSION = "vaga-v1";

export const PROTECTED_FACTORS = [
  "idade",
  "sexo",
  "origem",
  "raca_cor",
  "estado_civil",
  "situacao_familiar",
  "deficiencia",
  "reabilitacao",
  "saude",
  "religiao",
  "politica_sindicato",
  "orientacao_sexual",
  "aparencia",
  "foto",
] as const;
export type ProtectedFactor = (typeof PROTECTED_FACTORS)[number];

/** The reasons an affirmative vacancy may name in its text, though never as a criterion. */
export const AFFIRMATIVE_FACTORS: readonly ProtectedFactor[] = ["raca_cor", "deficiencia"];

/** Lower case, no accents, one space between words: the criterion as the patterns read it. */
function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, " ")
    .trim();
}

// What follows a number of years when they are of experience, not of age.
const NOT_AGE = String.raw`(?!\s+(?:de|em|na|no)\s+(?:experiencia|pratica|atuacao|formad|formacao|carreira|oab|inscricao|mercado|escritorio|advocacia|profissao|area))`;

const PATTERNS: readonly { factor: ProtectedFactor; pattern: RegExp }[] = [
  { factor: "idade", pattern: /\bidade\b/u },
  {
    factor: "idade",
    pattern: new RegExp(
      String.raw`\b(?:ate|entre|acima de|abaixo de|maior(?:es)? de|menor(?:es)? de|no maximo|no minimo)\s+\d{2}\s+(?:e|a)?\s*(?:\d{2}\s+)?anos\b${NOT_AGE}`,
      "u",
    ),
  },
  { factor: "idade", pattern: new RegExp(String.raw`\b\d{2}\s+a\s+\d{2}\s+anos\b${NOT_AGE}`, "u") },
  { factor: "idade", pattern: /\bjove(?:m|ns)\b|\bnascid[oa]s?\s+(?:apos|antes|entre|depois)\b/u },
  { factor: "sexo", pattern: /\bsexo\b|\bgenero\s+(?:masculino|feminino)\b/u },
  {
    factor: "sexo",
    pattern:
      /\b(?:somente|apenas|preferencialmente|so|exclusivamente)\s+(?:homens?|mulheres?|masculino|feminino|candidatas|rapazes|mocas)\b/u,
  },
  { factor: "sexo", pattern: /^(?:homem|homens|mulher|mulheres|masculino|feminino|rapaz|moca)$/u },
  { factor: "origem", pattern: /\b(?:naturalidade|nacionalidade|natural de|nascid[oa]s?\s+em|sotaque)\b/u },
  {
    factor: "raca_cor",
    pattern: /\b(?:raca|etnia|etnico|cor da pele|brancos?|brancas?|negros?|negras?|pardos?|pardas?|indigenas?)\b/u,
  },
  {
    factor: "estado_civil",
    pattern: /\b(?:estado civil|solteir[oa]s?|casad[oa]s?|divorciad[oa]s?|viuv[oa]s?|uniao estavel)\b/u,
  },
  {
    factor: "situacao_familiar",
    pattern:
      /\b(?:situacao familiar|(?:sem|com|ter|nao ter|possuir|nao possuir)\s+filhos|gravid[ae]z?|gestantes?|planeja(?:r)? ter filhos)\b/u,
  },
  { factor: "deficiencia", pattern: /\b(?:deficiencias?|deficientes?|pcd|pessoa com deficiencia)\b/u },
  { factor: "reabilitacao", pattern: /\breabilita/u },
  {
    factor: "saude",
    pattern:
      /\b(?:boa saude|estado de saude|condicao de saude|problemas? de saude|historico de saude|atestado (?:medico|de saude)|doencas?|cid)\b/u,
  },
  {
    factor: "religiao",
    pattern: /\b(?:religi\w*|catolic[oa]s?|evangelic[oa]s?|cristaos?|crista|espirita|umbandista)\b/u,
  },
  {
    factor: "politica_sindicato",
    pattern: /\b(?:filiacao (?:partidaria|sindical)|partido politico|sindicalizad[oa]s?|filiad[oa] a sindicato)\b/u,
  },
  {
    factor: "orientacao_sexual",
    pattern: /\b(?:orientacao sexual|heterossexua\w*|homossexua\w*|gays?|lesbicas?|bissexua\w*)\b/u,
  },
  {
    factor: "aparencia",
    pattern: /\b(?:aparencia|altura|peso|magr[oa]s?|bonit[oa]s?|bem apessoad[oa]s?|estetica pessoal)\b/u,
  },
  { factor: "foto", pattern: /\b(?:fotos?|fotografias?|selfies?|imagem pessoal)\b/u },
];

// A criterion about what the candidate knows or did ("experiência em direito da pessoa com deficiência") names a
// subject, not the candidate: only the reasons no subject carries (an age in years, a photo) are read in it.
const SUBJECT =
  /^(?:experiencia|atuacao|conhecimentos?|pratica|formacao|especializacao|pos graduacao|pos|cursos?|vivencia|dominio)\s+(?:em|de|na|no|com|sobre)\b/u;
const IN_ANY_SUBJECT: readonly ProtectedFactor[] = ["idade", "foto"];

export interface ProtectedCriterion {
  factor: ProtectedFactor;
  /** The words of the criterion that showed it, as read (lower case, no accents). */
  words: string;
}

/** The first reason a vacancy's criterion may not ask, or null when it asks none of them. */
export function protectedCriterion(text: string | null | undefined): ProtectedCriterion | null {
  const read = plain(text ?? "");
  if (read === "") return null;
  const subject = SUBJECT.test(read);
  for (const { factor, pattern } of PATTERNS) {
    if (subject && !IN_ANY_SUBJECT.includes(factor)) continue;
    const match = pattern.exec(read);
    if (match) return { factor, words: match[0].trim() };
  }
  return null;
}

/** Each criterion a vacancy may not ask, by its place in the list, with the reason and the words. */
export function criteriaProblems(
  criteria: readonly string[],
): { index: number; factor: ProtectedFactor; words: string }[] {
  return criteria.flatMap((criterion, index) => {
    const found = protectedCriterion(criterion);
    return found ? [{ index, factor: found.factor, words: found.words }] : [];
  });
}

/** What the rule says of each criterion, as the command stores it with the rule's version. */
export function criteriaChecks(criteria: readonly string[]): { text: string; factor: ProtectedFactor | null }[] {
  return criteria.map((text) => ({ text, factor: protectedCriterion(text)?.factor ?? null }));
}

// ---------- The reading of a résumé ----------

export const RESUME_TASK = "vaga.curriculo.leitura";

/** The board's columns, in the order a selection goes through them. */
export const CANDIDATE_STAGES = [
  "inscritos",
  "triagem",
  "entrevista_rh",
  "teste",
  "entrevista_gestor",
  "proposta",
  "contratado",
] as const;
export type CandidateStage = (typeof CANDIDATE_STAGES)[number];
export const isCandidateStage = (value: unknown): value is CandidateStage =>
  typeof value === "string" && (CANDIDATE_STAGES as readonly string[]).includes(value);

export type MarkState = "met" | "unmet" | "unknown";

export interface Criterion {
  id: string;
  position: number;
  text: string;
}

/** The most of an excerpt kept with a mark. */
export const EXCERPT_MOST = 400;

/** The briefing of a résumé's reading: the vacancy's criteria by their numbers, never anybody's data. */
export const resumeBriefing = (criteria: readonly Criterion[]): string =>
  ["Critérios da vaga:", ...criteria.map((criterion) => `${criterion.position}. ${criterion.text}`)].join("\n");

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const STATE: Readonly<Record<string, MarkState>> = {
  atendido: "met",
  nao_atendido: "unmet",
  nao_informado: "unknown",
};

/**
 * What OneJur read of a résumé, as the database keeps it: one mark per criterion of the vacancy, by its number; a
 * number the vacancy has not, a repeated one or a state outside the three is left out, and a criterion not answered
 * is not informed. A mark not informed carries no excerpt. Never a score nor an order.
 */
export function resumeMarksOf(
  raw: unknown,
  criteria: readonly Criterion[],
): { criterionId: string; state: MarkState; excerpt: string }[] {
  const answer = record(raw) ?? {};
  const byPosition = new Map(criteria.map((criterion) => [criterion.position, criterion.id]));
  const read = new Map<string, { state: MarkState; excerpt: string }>();
  for (const item of Array.isArray(answer.criterios) ? answer.criterios : []) {
    const row = record(item);
    const position = typeof row?.numero === "number" ? row.numero : Number(row?.numero);
    const criterionId = Number.isInteger(position) ? byPosition.get(position) : undefined;
    const state = typeof row?.estado === "string" ? STATE[row.estado] : undefined;
    if (!row || !criterionId || !state || read.has(criterionId)) continue;
    const excerpt =
      state === "unknown"
        ? ""
        : (typeof row.trecho === "string" ? row.trecho : "").replace(/\s+/gu, " ").trim().slice(0, EXCERPT_MOST);
    read.set(criterionId, { state, excerpt });
  }
  return criteria.map((criterion) => ({
    criterionId: criterion.id,
    ...(read.get(criterion.id) ?? { state: "unknown" as const, excerpt: "" }),
  }));
}
