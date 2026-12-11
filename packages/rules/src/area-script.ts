/**
 * The script of a firm's own area (parity ID-036; ONE's 0273, the owner, 2026-11-20): what OneJur proposes and the
 * firm publishes, a version at a time. How to attend a client of the area (the kinds of case and the triage's
 * questions, each option marked by the firm's criterion), the documents each kind asks, the stages over the common
 * cycle of a case, the work outside the lawsuit (each said as the client's or the firm's), the pieces it writes, its
 * words on fees, doubts and a refusal, the courts it runs in, and the sensitive data it holds. Pure: the shape, as the
 * task answers it, the person edits it or the database keeps it, every text kept within the rules of writing (the
 * database checks them again, private.area_script_problem); and the conversations of example the firm reads before
 * it publishes, written from the very texts OneJur sends, in the treatment of the firm's profile (ID-A10).
 */
import {
  CRITERIA,
  OTHER_TYPE,
  triageQuestions,
  triageVerdict,
  type Criterion,
  type TriageAnswers,
  type TriageScript,
} from "./area-triage.ts";
import { cleanReply } from "./reply.ts";

export const SCRIPT_TASK = "escritorio.roteiro";

/** The kinds of document OneJur reads as it does today; anything else is "other", named by the script. */
export const SCRIPT_DOCUMENT_KINDS = [
  "identity",
  "address_proof",
  "income_proof",
  "contract",
  "evidence",
  "receipt",
  "other",
] as const;
export type ScriptDocumentKind = (typeof SCRIPT_DOCUMENT_KINDS)[number];

/** Where in the common cycle of a case a stage or a work comes. */
export const SCRIPT_PHASES = ["documentos", "assinatura", "peca", "protocolo", "processo", "encerramento"] as const;
export type ScriptPhase = (typeof SCRIPT_PHASES)[number];

/** Who does a work outside the lawsuit: the client, or a person of the firm. OneJur's own work is the core's. */
export const SCRIPT_WORKERS = ["cliente", "escritorio"] as const;
export type ScriptWorker = (typeof SCRIPT_WORKERS)[number];

export const SENSITIVE_DATA = ["saude", "criancas", "outro"] as const;
export type SensitiveData = (typeof SENSITIVE_DATA)[number];

export interface ScriptDocument {
  chave: string;
  nome: string;
  tipo: ScriptDocumentKind;
  /** Of the case, or of each person of it. */
  por: "caso" | "pessoa";
  /** Without it the case does not go to court; one that is not is asked once. */
  essencial: boolean;
}
export interface ScriptCaseType {
  chave: string;
  nome: string;
  documentos: ScriptDocument[];
  pecas: string[];
}
export interface ScriptOption {
  chave: string;
  texto: string;
  criterio: Criterion;
}
export interface ScriptQuestion {
  chave: string;
  texto: string;
  tipos: string[];
  opcoes: ScriptOption[];
}
export interface ScriptStage {
  chave: string;
  nome: string;
  fase: ScriptPhase;
}
export interface ScriptWork {
  chave: string;
  nome: string;
  quem: ScriptWorker;
  fase: ScriptPhase;
  tipos: string[];
}
export interface ScriptCourt {
  tribunal: string;
  sistema: string;
}
export interface ScriptSensitive {
  dado: SensitiveData;
  nome: string;
  guarda_anos: number;
}

export interface AreaScript {
  tipos: ScriptCaseType[];
  perguntas: ScriptQuestion[];
  etapas: ScriptStage[];
  tarefas: ScriptWork[];
  honorarios: string;
  duvidas: string;
  recusa: string;
  tribunais: ScriptCourt[];
  sensiveis: ScriptSensitive[];
}

/** The sizes the database keeps too. */
export const SCRIPT_LIMITS = {
  types: 12,
  documents: 20,
  pieces: 10,
  questions: 12,
  options: 8,
  stages: 15,
  works: 30,
  courts: 20,
  sensitive: 10,
} as const;

/** The most characters of a change a person asks of a script, and of the reason a published one is withdrawn. */
export const SCRIPT_CHANGE_MOST = 1000;
export const WITHDRAW_REASON_MOST = 1000;

/** A text of one line within the rules of writing and its size; empty when nothing is left. */
const text = (value: unknown, most: number): string =>
  typeof value === "string" ? (cleanReply(value.replace(/\s+/g, " "), most) ?? "") : "";

/** A long text (fees, doubts): its lines kept, never more than one blank line between them. */
const longText = (value: unknown, most: number): string =>
  typeof value === "string" ? (cleanReply(value.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n"), most) ?? "") : "";

const records = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    : [];

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

/** A key of the script: a few plain letters, made from the name where the answer gave none. */
export function keyOf(value: unknown, name: string): string {
  const raw = typeof value === "string" && value.trim() ? value : name;
  const key = raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40)
    .replace(/_+$/g, "");
  return key.length >= 2 ? key : `item_${key || "x"}`;
}

/** The items of a list, each with a key of its own (a repeated key takes a number). */
function unique<T extends { chave: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.map((item) => {
    let key = item.chave;
    for (let n = 2; seen.has(key); n += 1) key = `${item.chave.slice(0, 36)}_${n}`;
    seen.add(key);
    return { ...item, chave: key };
  });
}

/** A script, as the task answers it, the person edits it or the database keeps it; null for one that is none. */
export function scriptOf(raw: unknown): AreaScript | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;

  const tipos = unique(
    records(row.tipos)
      .map((item) => {
        const nome = text(item.nome, 80);
        return {
          chave: keyOf(item.chave, nome),
          nome,
          documentos: unique(
            records(item.documentos)
              .map((document) => {
                const name = text(document.nome, 120);
                return {
                  chave: keyOf(document.chave, name),
                  nome: name,
                  tipo: pick(document.tipo, SCRIPT_DOCUMENT_KINDS, "other"),
                  por: pick(document.por, ["caso", "pessoa"] as const, "caso"),
                  essencial: document.essencial !== false,
                };
              })
              .filter((document) => document.nome.length >= 2)
              .slice(0, SCRIPT_LIMITS.documents),
          ),
          pecas: (Array.isArray(item.pecas) ? item.pecas : [])
            .map((piece) => text(piece, 120))
            .filter((piece) => piece.length >= 2)
            .slice(0, SCRIPT_LIMITS.pieces),
        };
      })
      .filter((item) => item.nome.length >= 2)
      .slice(0, SCRIPT_LIMITS.types),
  );
  if (tipos.length === 0) return null;
  const typeKeys = new Set(tipos.map((item) => item.chave));
  const typesOf = (value: unknown): string[] =>
    Array.isArray(value)
      ? [...new Set(value.filter((key): key is string => typeof key === "string" && typeKeys.has(key)))]
      : [];

  const perguntas = unique(
    records(row.perguntas)
      .map((item) => {
        const texto = text(item.texto, 300);
        return {
          chave: keyOf(item.chave, texto),
          texto,
          tipos: typesOf(item.tipos),
          opcoes: unique(
            records(item.opcoes)
              .map((option) => {
                const label = text(option.texto, 80);
                return {
                  chave: keyOf(option.chave, label),
                  texto: label,
                  criterio: pick(option.criterio, CRITERIA, "pessoa"),
                };
              })
              .filter((option) => option.texto.length >= 1)
              .slice(0, SCRIPT_LIMITS.options),
          ),
        };
      })
      .filter((item) => item.texto.length >= 5 && item.opcoes.length >= 2)
      .slice(0, SCRIPT_LIMITS.questions),
  );

  const etapas = unique(
    records(row.etapas)
      .map((item) => {
        const nome = text(item.nome, 80);
        return { chave: keyOf(item.chave, nome), nome, fase: pick(item.fase, SCRIPT_PHASES, "processo") };
      })
      .filter((item) => item.nome.length >= 2)
      .slice(0, SCRIPT_LIMITS.stages),
  );

  const tarefas = unique(
    records(row.tarefas)
      .map((item) => {
        const nome = text(item.nome, 120);
        return {
          chave: keyOf(item.chave, nome),
          nome,
          quem: pick(item.quem, SCRIPT_WORKERS, "escritorio"),
          fase: pick(item.fase, SCRIPT_PHASES, "documentos"),
          tipos: typesOf(item.tipos),
        };
      })
      .filter((item) => item.nome.length >= 2)
      .slice(0, SCRIPT_LIMITS.works),
  );

  return {
    tipos,
    perguntas,
    etapas,
    tarefas,
    honorarios: longText(row.honorarios, 1500),
    duvidas: longText(row.duvidas, 3000),
    recusa: text(row.recusa, 500),
    tribunais: records(row.tribunais)
      .map((item) => ({ tribunal: text(item.tribunal, 40), sistema: text(item.sistema, 40) }))
      .filter((item) => item.tribunal.length >= 2)
      .slice(0, SCRIPT_LIMITS.courts),
    sensiveis: records(row.sensiveis)
      .map((item) => ({
        dado: pick(item.dado, SENSITIVE_DATA, "outro"),
        nome: text(item.nome, 120),
        guarda_anos: Math.min(30, Math.max(1, Math.round(Number(item.guarda_anos) || 5))),
      }))
      .filter((item) => item.nome.length >= 2)
      .slice(0, SCRIPT_LIMITS.sensitive),
  };
}

/**
 * What a script being corrected by hand still lacks, each by its place ("tipos.0.nome", "perguntas.1.opcoes"): a text
 * left blank, or a question with fewer than two answers. scriptOf would drop these lines, so the editor says them
 * before it saves and nothing typed is lost in silence.
 */
export function scriptHoles(script: AreaScript): string[] {
  const holes: string[] = [];
  const need = (value: string, least: number, place: string) => {
    if (text(value, 3000).length < least) holes.push(place);
  };
  script.tipos.forEach((type, i) => {
    need(type.nome, 2, `tipos.${i}.nome`);
    type.documentos.forEach((document, j) => need(document.nome, 2, `tipos.${i}.documentos.${j}.nome`));
  });
  script.perguntas.forEach((question, i) => {
    need(question.texto, 5, `perguntas.${i}.texto`);
    question.opcoes.forEach((option, j) => need(option.texto, 1, `perguntas.${i}.opcoes.${j}.texto`));
    if (question.opcoes.length < 2) holes.push(`perguntas.${i}.opcoes`);
  });
  script.etapas.forEach((stage, i) => need(stage.nome, 2, `etapas.${i}.nome`));
  script.tarefas.forEach((work, i) => need(work.nome, 2, `tarefas.${i}.nome`));
  script.tribunais.forEach((court, i) => need(court.tribunal, 2, `tribunais.${i}.tribunal`));
  script.sensiveis.forEach((data, i) => need(data.nome, 2, `sensiveis.${i}.nome`));
  return holes;
}

/** A key for a line the person adds: its own, and kept while they rename it, so what names it keeps naming it. */
export function newScriptKey(prefix: string, taken: readonly string[]): string {
  let n = taken.length + 1;
  while (taken.includes(`${prefix}_${n}`)) n += 1;
  return `${prefix}_${n}`;
}

/** What the rule of the triage reads of a script (`./area-triage`). */
export function triageScriptOf(script: AreaScript): TriageScript {
  return {
    types: script.tipos.map((type) => ({ key: type.chave, name: type.nome })),
    questions: script.perguntas.map((question) => ({
      key: question.chave,
      text: question.texto,
      types: question.tipos,
      options: question.opcoes.map((option) => ({ key: option.chave, text: option.texto, criterion: option.criterio })),
    })),
  };
}

// ---------- What OneJur writes to a client of the area, in the treatment of the firm's profile ----------

/** How the firm treats its clients (the profile's treatment): "você", or "o senhor ou a senhora". */
export type Treatment = "voce" | "senhor";

/** The person who reads, in the profile's treatment: the subject of a sentence. */
const you = (treatment: Treatment): string => (treatment === "senhor" ? "o senhor ou a senhora" : "você");

/** The options of a question, numbered. */
export function numbered(options: readonly string[]): string {
  return options.map((option, index) => `${index + 1}. ${option}`).join("\n");
}

const OTHER_TYPE_TEXT = "Outro assunto";
const ANSWER_BY_NUMBER = "Responda com o número.";

/** The question of the kind of case, with the area's kinds and "Outro assunto". */
export function typeQuestionText(script: AreaScript, areaName: string, treatment: Treatment): string {
  const options = numbered([...script.tipos.map((type) => type.nome), OTHER_TYPE_TEXT]);
  return `Para eu entender o seu caso de ${areaName}, qual destes é o mais perto do que ${you(treatment)} precisa?\n${options}\n${ANSWER_BY_NUMBER}`;
}

/** The options of the kind of case, as the reply is read against them. */
export function typeOptions(script: AreaScript): { key: string; text: string }[] {
  return [
    ...script.tipos.map((type) => ({ key: type.chave, text: type.nome })),
    { key: OTHER_TYPE, text: OTHER_TYPE_TEXT },
  ];
}

/** A question of the script, with its options numbered. */
export function scriptQuestionText(question: ScriptQuestion): string {
  return `${question.texto}\n${numbered(question.opcoes.map((option) => option.texto))}\n${ANSWER_BY_NUMBER}`;
}

/** The firm's words when it does not take the case; a kind refusal of OneJur's where it wrote none. */
export function refusalText(script: AreaScript, areaName: string, treatment: Treatment): string {
  return (
    script.recusa ||
    `Obrigado por contar. Pelo que ${you(treatment)} respondeu, o escritório não vai poder cuidar deste caso de ${areaName}. Se tiver outra questão, é só escrever aqui.`
  );
}

/** The options of the firm's offer, in order: going on, a doubt first, or not now. */
export const OFFER_OPTIONS = ["Quero seguir", "Tenho dúvidas", "Agora não"] as const;

/** The offer, with the area's words on fees. */
export function areaOfferText(script: AreaScript, treatment: Treatment): string {
  const fees = script.honorarios ? `\n\n${script.honorarios}` : "";
  const asks =
    treatment === "senhor"
      ? "O senhor ou a senhora quer que o escritório siga com o caso?"
      : "Quer que o escritório siga com o seu caso?";
  return `Pelo que ${you(treatment)} contou, o escritório pode cuidar do caso.${fees}\n\n${asks}\n${numbered(OFFER_OPTIONS)}\n${ANSWER_BY_NUMBER}`;
}

/** What OneJur says when a person of the firm takes the conversation on. */
export function calledText(treatment: Treatment): string {
  return treatment === "senhor"
    ? "Uma pessoa do escritório vai continuar esta conversa com o senhor ou a senhora."
    : "Uma pessoa do escritório vai continuar esta conversa com você.";
}

export interface ExampleMessage {
  quem: "cliente" | "escritorio";
  texto: string;
}
export interface ExampleConversation {
  titulo: string;
  mensagens: ExampleMessage[];
}

/**
 * The conversations of example of a script: one that goes on to the offer, answering each question with its first
 * option that says "segue", and, where some option says "não atendemos" or "uma pessoa decide", one that ends there.
 * Each message is the one OneJur will send, in the treatment of the firm's profile.
 */
export function exampleConversations(
  script: AreaScript,
  areaName: string,
  treatment: Treatment,
): ExampleConversation[] {
  const triage = triageScriptOf(script);
  const type = script.tipos[0];
  if (!type) return [];
  const opening: ExampleMessage = {
    quem: "cliente",
    texto: `Oi, preciso de ajuda com ${type.nome.replace(/[\s.!?;:,]+$/u, "").toLowerCase()}.`,
  };

  const walk = (choose: (question: ScriptQuestion) => string | null): ExampleMessage[] => {
    const mensagens: ExampleMessage[] = [opening];
    const said: TriageAnswers = { type: null, answers: {} };
    if (script.tipos.length > 1) {
      mensagens.push(
        { quem: "escritorio", texto: typeQuestionText(script, areaName, treatment) },
        { quem: "cliente", texto: "1" },
      );
      said.type = type.chave;
    }
    for (let guard = 0; guard < 20; guard += 1) {
      const verdict = triageVerdict(triage, said);
      if (verdict.outcome === "goes") {
        mensagens.push({ quem: "escritorio", texto: areaOfferText(script, treatment) });
        return mensagens;
      }
      if (verdict.outcome === "declined") {
        mensagens.push({ quem: "escritorio", texto: refusalText(script, areaName, treatment) });
        return mensagens;
      }
      if (verdict.outcome === "person") {
        mensagens.push({ quem: "escritorio", texto: calledText(treatment) });
        return mensagens;
      }
      const next = verdict.next;
      if (next.ask !== "question") break;
      const question = script.perguntas.find((candidate) => candidate.chave === next.question.key);
      if (!question) break;
      const chosen = choose(question) ?? question.opcoes[0]?.chave ?? "";
      const index = question.opcoes.findIndex((option) => option.chave === chosen);
      mensagens.push(
        { quem: "escritorio", texto: scriptQuestionText(question) },
        { quem: "cliente", texto: String(index + 1) },
      );
      said.answers[question.chave] = chosen;
    }
    return mensagens;
  };

  const goesOn = (question: ScriptQuestion) =>
    question.opcoes.find((option) => option.criterio === "segue")?.chave ?? null;
  const examples: ExampleConversation[] = [{ titulo: "Um caso que o escritório aceita", mensagens: walk(goesOn) }];

  // The first question of the kind with an option that ends the triage, answered with it.
  const stop = triageQuestions(triage, type.chave)
    .map((question) => script.perguntas.find((candidate) => candidate.chave === question.key))
    .find((question) => question?.opcoes.some((option) => option.criterio !== "segue"));
  if (stop) {
    const option =
      stop.opcoes.find((candidate) => candidate.criterio === "nao_atendemos") ??
      stop.opcoes.find((candidate) => candidate.criterio === "pessoa");
    if (option) {
      examples.push({
        titulo:
          option.criterio === "nao_atendemos" ? "Um caso que o escritório não aceita" : "Um caso que uma pessoa decide",
        mensagens: walk((question) => (question.chave === stop.chave ? option.chave : goesOn(question))),
      });
    }
  }
  return examples;
}
