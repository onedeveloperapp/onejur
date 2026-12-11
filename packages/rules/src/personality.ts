/**
 * The firm's profile (parity ID-035; ONE's 0272): how the firm speaks to its clients, written by OneJur from what the
 * setup gathered and approved by the firm on three example messages. Every message OneJur writes for the firm follows
 * it, within the rules that hold for everybody, which it never overrides: the database refuses a profile that breaks
 * them (private.personality_problem), and the profile reaches a conversation's model as data, never as an instruction.
 * Pure: what the task's answer is, kept within the rules of writing before the database checks them again, and what
 * of it a conversation's model reads.
 */
import { cleanReply } from "@onejur/rules/reply";

export const PERSONALITY_TASK = "escritorio.personalidade";

export const TREATMENTS = ["voce", "senhor"] as const;
export const TONES = ["proximo", "formal"] as const;
export const LENGTHS = ["curtas", "explicadas"] as const;

export type Treatment = (typeof TREATMENTS)[number];

export interface FirmProfile {
  apresentacao: { nome: string; sobre: string; cidades: string[] };
  tratamento: Treatment;
  tom: (typeof TONES)[number];
  tamanho: (typeof LENGTHS)[number];
  areas: { area: string; aceita: string; nao_aceita: string }[];
  fora_do_horario: string;
  honorarios: string;
  duvidas: string;
  evitar: string[];
}

export interface ProfileExample {
  situacao: string;
  mensagem: string;
}

/** A text of the profile within the rules of writing and its size; empty when nothing is left. */
const text = (value: unknown, most: number): string =>
  typeof value === "string" ? (cleanReply(value.replace(/\s+/g, " "), most) ?? "") : "";

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

const records = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    : [];

const texts = (value: unknown, most: number, count: number): string[] =>
  Array.isArray(value)
    ? value
        .map((item) => text(item, most))
        .filter(Boolean)
        .slice(0, count)
    : [];

/** A profile as the task answers it or the database keeps it, every text kept within the rules; null for none. */
export function profileOf(raw: unknown): FirmProfile | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const presentation =
    typeof row.apresentacao === "object" && row.apresentacao !== null
      ? (row.apresentacao as Record<string, unknown>)
      : {};
  return {
    apresentacao: {
      nome: text(presentation.nome, 120),
      sobre: text(presentation.sobre, 300),
      cidades: texts(presentation.cidades, 80, 20),
    },
    tratamento: pick(row.tratamento, TREATMENTS, "voce"),
    tom: pick(row.tom, TONES, "proximo"),
    tamanho: pick(row.tamanho, LENGTHS, "curtas"),
    areas: records(row.areas)
      .map((item) => ({
        area: text(item.area, 80),
        aceita: text(item.aceita, 300),
        nao_aceita: text(item.nao_aceita, 300),
      }))
      .filter((item) => item.area)
      .slice(0, 30),
    fora_do_horario: text(row.fora_do_horario, 300),
    honorarios: text(row.honorarios, 800),
    duvidas: text(row.duvidas, 1200),
    evitar: texts(row.evitar, 200, 10),
  };
}

/** The example messages written with a profile, kept within the rules: at most three, each with its situation. */
export function examplesOf(raw: unknown): ProfileExample[] {
  return records(raw)
    .map((item) => ({ situacao: text(item.situacao, 120), mensagem: text(item.mensagem, 700) }))
    .filter((item) => item.situacao && item.mensagem)
    .slice(0, 3);
}

/** The task's answer as a profile and its examples; null for an answer that is none or brought no example. */
export function personalityOutputOf(raw: unknown): { profile: FirmProfile; examples: ProfileExample[] } | null {
  const profile = profileOf(raw);
  if (!profile) return null;
  const examples = examplesOf((raw as Record<string, unknown>).exemplos);
  return examples.length > 0 ? { profile, examples } : null;
}

/**
 * What of the profile a conversation's model reads, as data: how the firm presents itself and treats its clients,
 * its words out of hours and what it does not want said; a doubt's model also the firm's words on fees and doubts.
 */
export function profileForModel(profile: FirmProfile, withDoubts = false): Record<string, unknown> {
  return {
    apresentacao: profile.apresentacao,
    tratamento: profile.tratamento,
    tom: profile.tom,
    tamanho: profile.tamanho,
    fora_do_horario: profile.fora_do_horario,
    evitar: profile.evitar,
    ...(withDoubts ? { honorarios: profile.honorarios, duvidas: profile.duvidas } : {}),
  };
}

/** The most characters of a change a person asks of the profile, and of the address of the firm's site. */
export const CHANGE_MOST = 1000;
export const SITE_MOST = 300;

/**
 * The address of the firm's site as the person typed it, made whole (https:// when it came with no scheme), or null
 * when it is none: http or https, a name with a dot, no space, at most SITE_MOST characters. The reader of the site
 * checks it again, with where its name leads, before reading it.
 */
export function siteAddressOf(typed: string): string | null {
  const trimmed = typed.trim();
  if (!trimmed) return null;
  const whole = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (whole.length > SITE_MOST || /\s/.test(whole)) return null;
  if (!/^https?:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(:[0-9]{2,5})?(\/\S*)?$/.test(whole)) return null;
  return whole;
}
