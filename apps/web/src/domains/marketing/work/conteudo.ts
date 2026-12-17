// What OneJur gives the AI for the Conteúdo (parity MK-040, MK-042 to MK-044): the questions of an area to find the
// subjects asked (conteudo.temas), a piece to write, rewrite, correct or shorten (conteudo.pauta), and a pauta to read
// as a lawyer would (conteudo.leitura_oab). Pure: the handlers read the database and call the AI; every identifier
// (a CPF, a phone, an e-mail, a lawsuit's number) is masked before any of it reaches the model.
import {
  type ContentFormat,
  type ContentNetwork,
  type ContentPauta,
  type ContentSlide,
  slideOf,
} from "@onejur/rules/conteudo";
import { maskIdentifiers } from "@onejur/rules/modelo-de-documento";
import { profileForModel, profileOf } from "@onejur/rules/personality";

/** What the reading of an area reads (worker.topics_target). */
export interface TopicsTarget {
  org_id: string;
  area: string | null;
  period_from: string;
  period_to: string;
  conversations: number;
  questions: unknown;
  doubts: string | null;
  ideas: unknown;
}

/** What the writing of a piece reads (worker.content_write_target). */
export interface WriteTarget {
  org_id: string;
  work: "write" | "rewrite" | "shorten";
  work_at: string;
  area: string | null;
  title: string;
  asked: number;
  examples: unknown;
  network: ContentNetwork | null;
  format: string | null;
  /** The words a person of the firm asked the piece in (MK-082), with the format they chose; null otherwise. */
  request: string | null;
  format_asked: ContentFormat | null;
  planned_on: string | null;
  hook: string | null;
  caption: string | null;
  slides: unknown;
  change_note: string | null;
  shorten: unknown;
  firm: string | null;
  has_logo: boolean;
  profile: unknown;
}

/** The person's questions as the model may read them: identifiers masked, 280 characters each, eight at least. */
export function questionsOf(target: Pick<TopicsTarget, "questions">): string[] {
  return (Array.isArray(target.questions) ? target.questions : [])
    .map((question) => maskIdentifiers(String(question ?? "")).slice(0, 280))
    .filter((question) => question.trim().length >= 8)
    .slice(0, 300);
}

/** The doubts the area's script answers, masked, at most 4000 characters; empty when it has none. */
export const doubtsOf = (target: Pick<TopicsTarget, "doubts">): string =>
  maskIdentifiers(target.doubts ?? "")
    .trim()
    .slice(0, 4000);

/** Whether an area has nothing to read: no question and no doubt in its script. Recorded with no AI. */
export const nothingToRead = (target: TopicsTarget): boolean =>
  questionsOf(target).length === 0 && doubtsOf(target) === "";

/** The ideas the area already has, as the model reads them, so a subject asked again keeps its idea. */
const ideasOf = (target: Pick<TopicsTarget, "ideas">): unknown[] =>
  (Array.isArray(target.ideas) ? target.ideas : []).slice(0, 40);

/** What conteudo.temas is given: the input that keys the run, and the message the model reads. */
export function topicsRequest(target: TopicsTarget): { input: Record<string, unknown>; content: string } {
  const questions = questionsOf(target);
  const doubts = doubtsOf(target);
  const ideas = ideasOf(target);
  return {
    input: { area: target.area ?? "", de: target.period_from, ate: target.period_to, mensagens: questions.length },
    content: [
      `Área: ${target.area ?? "não dita"}.`,
      `Período: de ${target.period_from} a ${target.period_to}.`,
      "",
      `Mensagens das pessoas (${questions.length}):`,
      ...(questions.length > 0 ? questions.map((question) => `- ${question}`) : ["nenhuma"]),
      "",
      "Dúvidas que o roteiro da área já responde:",
      doubts || "nenhuma",
      "",
      "Ideias que o escritório já tem nessa área:",
      ideas.length > 0 ? JSON.stringify(ideas) : "nenhuma",
      "",
      "Devolva os assuntos com o objeto pedido.",
    ].join("\n"),
  };
}

/** The modes of conteudo.pauta, in the words its prompt names. */
export const PAUTA_MODES = {
  write: "escrever",
  rewrite: "reescrever",
  shorten: "encurtar",
  correct: "corrigir",
} as const;
export type PautaMode = (typeof PAUTA_MODES)[keyof typeof PAUTA_MODES];

/** The piece as the AI reads it again: its texts only. */
export const pieceText = (pauta: { gancho: string | null; legenda: string | null; slides: unknown }): string =>
  JSON.stringify({ gancho: pauta.gancho, legenda: pauta.legenda, slides: pauta.slides });

/** The slides a piece holds now, read back from what the database keeps. */
export const slidesNow = (target: Pick<WriteTarget, "slides">): ContentSlide[] =>
  (Array.isArray(target.slides) ? target.slides : []).map(slideOf).filter((slide): slide is ContentSlide => !!slide);

/** A line that ends as a sentence: a period added only where the words did not end one. */
const sentence = (line: string): string => (/[.?!]$/u.test(line) ? line : `${line}.`);

/**
 * What every request of a piece says of it: the area, the subject, the questions or, for a piece a person of the firm
 * asked for, their words and the format they chose (MK-082), the network, the day, the voice.
 */
export function pieceAbout(target: WriteTarget): string[] {
  const examples = (Array.isArray(target.examples) ? target.examples : [])
    .map((example) => maskIdentifiers(String(example ?? "")).slice(0, 200))
    .filter(Boolean)
    .slice(0, 5);
  const request = target.request ? maskIdentifiers(target.request).slice(0, 1000) : "";
  const profile = profileOf(target.profile);
  return [
    `Área: ${target.area ?? "não dita"}.`,
    sentence(`Assunto: ${target.title}`),
    ...(request
      ? [sentence(`Pedido de uma pessoa do escritório: ${request}`)]
      : [
          `Quantos perguntaram ao atendimento: ${target.asked}.`,
          ...(examples.length > 0 ? ["Perguntas resumidas:", ...examples.map((example) => `- ${example}`)] : []),
        ]),
    `Rede: ${target.network ?? "instagram"}.`,
    ...(target.format_asked ? [`Formato pedido pelo escritório: ${target.format_asked}.`] : []),
    `Dia da publicação: ${target.planned_on ?? "a definir"}.`,
    `Perfil do escritório: ${
      profile
        ? JSON.stringify(profileForModel(profile))
        : "ainda não aprovado; escreva em tom cordial, simples e respeitoso"
    }.`,
  ];
}

/** What conteudo.pauta is given for one request: the input that keys the run, and the message the model reads. */
export function pautaRequest(
  target: WriteTarget,
  mode: PautaMode,
  extra: readonly string[],
  round: string,
): { input: Record<string, unknown>; content: string } {
  return {
    input: {
      modo: mode,
      assunto: target.title,
      rede: target.network,
      area: target.area,
      perguntas: target.asked,
      ...(target.format_asked ? { formato: target.format_asked } : {}),
      ...(target.request ? { pedido: true } : {}),
      rodada: round,
    },
    content: [`Modo: ${mode}.`, ...pieceAbout(target), "", ...extra, "", "Devolva a peça com o objeto pedido."].join(
      "\n",
    ),
  };
}

/** What the first request of a piece adds: the person's change with the piece now, or the piece to shorten. */
export function firstExtra(target: WriteTarget, fitLines: readonly string[]): string[] {
  const now = pieceText({ gancho: target.hook, legenda: target.caption, slides: target.slides });
  if (target.work === "rewrite") {
    return [
      `O que a pessoa do escritório pediu: ${maskIdentifiers(target.change_note ?? "").slice(0, 1000)}`,
      "",
      `A peça atual: ${now}`,
    ];
  }
  if (target.work === "shorten") {
    return [
      "Os slides que não couberam na arte:",
      ...(fitLines.length > 0 ? fitLines : ["- encurte os textos dos slides até os tamanhos pedidos"]),
      "",
      `A peça atual: ${now}`,
    ];
  }
  return [];
}

/** What the correction adds: what the OAB's rule found, where and by which article, with the piece now. */
export function correctExtra(
  findings: readonly { excerpt: string; where: string; article: string }[],
  pauta: Pick<ContentPauta, "gancho" | "legenda" | "slides">,
): string[] {
  return [
    "O que a regra da OAB achou:",
    ...findings.map((finding) => `- "${finding.excerpt}" em ${finding.where} (${finding.article})`),
    "",
    `A peça atual: ${pieceText(pauta)}`,
  ];
}

/** What the shortening adds: what the art would not fit, measured here, with the piece now. */
export function shortenExtra(lines: readonly string[], pauta: Pick<ContentPauta, "gancho" | "legenda" | "slides">) {
  return ["Os slides que não cabem na arte:", ...lines, "", `A peça atual: ${pieceText(pauta)}`];
}

/** What conteudo.leitura_oab is given: the network and the piece. */
export function readingRequest(
  target: WriteTarget,
  pauta: Pick<ContentPauta, "gancho" | "legenda" | "slides">,
): { input: Record<string, unknown>; content: string } {
  return {
    input: { assunto: target.title, rede: target.network },
    content: [
      `Rede: ${target.network ?? "instagram"}.`,
      `A peça: ${pieceText(pauta)}`,
      "",
      "Devolva os pontos com o objeto pedido.",
    ].join("\n"),
  };
}
