// The triage of a new contact by the script of a firm's own area (parity AT-029; the owner, 2026-11-20). The firm's
// table decides, never the AI: the AI only reads the client's answer into one of the options (atendimento.triagem) when
// its number or its very words do not. The script asks the kind of case (when the area has more than one) and its
// questions one by one; an answer marked "não atendemos" ends it with the firm's refusal; one marked "uma pessoa
// decide" goes on and then calls a person; every answer "segue" asks the client's name and makes the firm's offer, and
// "Quero seguir" opens the case of the area with the version of its script. Another subject in the middle, or a reply
// not understood twice, calls a person.
import {
  areaOfferText,
  calledText,
  OFFER_OPTIONS,
  refusalText,
  scriptOf,
  scriptQuestionText,
  triageScriptOf,
  typeOptions,
  typeQuestionText,
  type AreaScript,
  type Treatment,
} from "@onejur/rules/area-script";
import { optionOfReply, triageVerdict, type TriageAnswers } from "@onejur/rules/area-triage";
import { runForJob } from "../../../infra/ai.ts";
import type { JobContext } from "../../../infra/worker/types.ts";
import { t } from "../views/words.ts";

export const TRIAGE_TASK = "atendimento.triagem";

export type IntakeStep = "perguntas" | "nome" | "oferta" | "fim";

export interface IntakeState {
  area_id: string;
  script_id: string;
  type: string | null;
  answers: Record<string, string>;
  asked: string | null;
  tries: number;
  nome: string | null;
  etapa: IntakeStep;
}

export interface TriageArea {
  id: string;
  nome: string;
  script: { id: string; content: unknown } | null;
}

/** What the turn does next with a triage: the reply, the state to keep (null ends it), and what else it asks. */
export interface TriageStep {
  reply: string;
  state: IntakeState | null;
  callTeam?: string;
  openCase?: { name: string; caseType: string | null; scriptId: string };
  /** How the triage ended without a case nor a person called: the firm declined it, or the person said "Agora não". */
  end?: "declined" | "not_now";
}

/**
 * The client's full name, as they wrote it: two words or more of letters, with no number, at most 120 characters;
 * "meu nome é" and the like left out. Null for anything else, which OneJur asks again. Carried from ONE.
 */
export function nameOfReply(reply: string): string | null {
  const said = reply
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/^(meu nome (é|e)|me chamo|sou (o|a)?|eu sou( o| a)?|nome:?)\s+/iu, "")
    .replace(/[.,;:]+$/gu, "")
    .trim();
  if (!said || said.length > 120 || /\d/u.test(said) || /[^\p{L}\s'.-]/u.test(said)) return null;
  const words = said.split(" ").filter((word) => /\p{L}{2,}/u.test(word));
  return words.length >= 2 ? said : null;
}

/** The next ask of a triage, or where the contact goes, from the firm's table. */
function nextOf(script: AreaScript, area: TriageArea, state: IntakeState, treatment: Treatment): TriageStep {
  const said: TriageAnswers = { type: state.type, answers: state.answers };
  const verdict = triageVerdict(triageScriptOf(script), said);
  if (verdict.outcome === "pending") {
    if (verdict.next.ask === "type") {
      return { reply: typeQuestionText(script, area.nome, treatment), state: { ...state, asked: "tipo", tries: 0 } };
    }
    const question = script.perguntas.find(
      (q) => q.chave === (verdict.next as { question: { key: string } }).question.key,
    );
    return {
      reply: question ? scriptQuestionText(question) : t("triage.not_understood"),
      state: { ...state, asked: question?.chave ?? null, tries: 0 },
    };
  }
  if (verdict.outcome === "declined") {
    return { reply: refusalText(script, area.nome, treatment), state: null, end: "declined" };
  }
  if (verdict.outcome === "person") {
    return { reply: calledText(treatment), state: null, callTeam: t("triage.call_person", { area: area.nome }) };
  }
  const typed = { ...state, type: verdict.type };
  if (!typed.nome) return { reply: t("triage.name"), state: { ...typed, etapa: "nome", asked: "nome", tries: 0 } };
  return { reply: areaOfferText(script, treatment), state: { ...typed, etapa: "oferta", asked: "oferta", tries: 0 } };
}

/** A triage begun on the area the subject read. */
export function triageStart(area: TriageArea, treatment: Treatment, opening: string): TriageStep | null {
  const script = area.script ? scriptOf(area.script.content) : null;
  if (!script || !area.script) return null;
  const state: IntakeState = {
    area_id: area.id,
    script_id: area.script.id,
    type: null,
    answers: {},
    asked: null,
    tries: 0,
    nome: null,
    etapa: "perguntas",
  };
  const next = nextOf(script, area, state, treatment);
  return { ...next, reply: `${opening}\n\n${next.reply}` };
}

/** One more answer of the client to the triage under way. */
export async function triageAnswer(
  ctx: JobContext,
  input: {
    orgId: string;
    conversation: string;
    /** What the run is recorded about: the conversation, or the test phone's conversation (AT-038). */
    subjectType?: "conversation" | "attendant_test";
    state: IntakeState;
    area: TriageArea;
    treatment: Treatment;
    said: string;
    messages: { de: string; texto: string }[];
    /** The firm's words for "Agora não", or the platform's. */
    notNow?: string;
  },
): Promise<TriageStep> {
  const { state, area, treatment, said } = input;
  const script = area.script ? scriptOf(area.script.content) : null;
  if (!script) return { reply: calledText(treatment), state: null, callTeam: t("triage.call_script_gone") };
  const notUnderstood = (again: string): TriageStep =>
    state.tries >= 1
      ? { reply: calledText(treatment), state: null, callTeam: t("triage.call_not_understood", { area: area.nome }) }
      : { reply: `${t("triage.not_understood")}\n\n${again}`, state: { ...state, tries: state.tries + 1 } };

  if (state.etapa === "nome") {
    const name = nameOfReply(said);
    if (!name) return notUnderstood(t("triage.name"));
    return {
      reply: areaOfferText(script, treatment),
      state: { ...state, nome: name, etapa: "oferta", asked: "oferta", tries: 0 },
    };
  }
  if (state.etapa === "oferta") {
    const options = OFFER_OPTIONS.map((text, index) => ({ key: String(index + 1), text }));
    const chosen = optionOfReply(options, said);
    if (!chosen) return notUnderstood(areaOfferText(script, treatment));
    if (chosen.key === "1") {
      const typeName = script.tipos.find((type) => type.chave === state.type)?.nome ?? null;
      return {
        reply: t("triage.opened"),
        state: null,
        openCase: { name: state.nome ?? "", caseType: typeName, scriptId: state.script_id },
      };
    }
    if (chosen.key === "2") {
      return { reply: calledText(treatment), state: null, callTeam: t("triage.call_doubts", { area: area.nome }) };
    }
    return { reply: input.notNow ?? t("triage.not_now"), state: null, end: "not_now" };
  }

  // A question of the script, or the kind of case.
  const options =
    state.asked === "tipo"
      ? typeOptions(script)
      : (script.perguntas
          .find((q) => q.chave === state.asked)
          ?.opcoes.map((option) => ({ key: option.chave, text: option.texto })) ?? []);
  let key = optionOfReply(options, said)?.key ?? null;
  if (!key) {
    const question =
      state.asked === "tipo"
        ? typeQuestionText(script, area.nome, treatment)
        : (script.perguntas.find((q) => q.chave === state.asked)?.texto ?? "");
    const run = await runForJob(ctx, {
      orgId: input.orgId,
      task: TRIAGE_TASK,
      input: {
        pergunta: question,
        opcoes: options.map((o) => ({ chave: o.key, texto: o.text })),
        mensagens: input.messages,
      },
      subjectType: input.subjectType ?? "conversation",
      subjectId: input.conversation,
      requestedBy: null,
    });
    if (run.kind === "finished" || run.kind === "replayed") {
      if (run.output.outro_assunto === true) {
        return { reply: calledText(treatment), state: null, callTeam: t("triage.call_elsewhere", { area: area.nome }) };
      }
      const read = typeof run.output.opcao === "string" ? run.output.opcao.trim() : "";
      key = options.some((option) => option.key === read) ? read : null;
    }
  }
  const again =
    state.asked === "tipo"
      ? typeQuestionText(script, area.nome, treatment)
      : scriptQuestionText(script.perguntas.find((q) => q.chave === state.asked)!);
  if (!key) return notUnderstood(again);
  const answered: IntakeState =
    state.asked === "tipo"
      ? { ...state, type: key }
      : { ...state, answers: { ...state.answers, [state.asked ?? ""]: key } };
  return nextOf(script, area, answered, treatment);
}
