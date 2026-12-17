// OneJur's turn in a conversation (parity AT-019 to AT-022, AT-027), one call of the AI per turn. A person with a case
// is answered by atendimento.conversa; a new contact is read by atendimento.assunto: a subject of an area the firm has,
// read with certainty, opens a case from the conversation (when the firm lets OneJur do it alone, the decision
// open_case_from_chat) and sends the client's link; a greeting is answered in the platform's words; who wants to work at
// the firm in an open vacancy becomes its candidate (TR-072); anything else goes to the team. An answer of the AI goes out alone only when the firm's decision reply_client lets it and the rules on
// advertising flag nothing; otherwise it waits for a person to press "Enviar".
import { formatOab, formatPhoneBr } from "@onejur/fields";
import { clientNow, type ClientFacts } from "@onejur/rules/cliente-agora";
import { formatCnj } from "@onejur/rules/cnj";
import { checkMessage } from "@onejur/rules/publicity";
import { fill } from "../../../infra/catalog.ts";
import { chosenTime, isOfferMessage, momentWords, timeLabel } from "@onejur/rules/meetings";
import { chooseColleague } from "@onejur/rules/referral";
import { runForJob } from "../../../infra/ai.ts";
import { appOrigin } from "../../../infra/signatures.ts";
import { DeferError, type Handler } from "../../../infra/worker/types.ts";
import { assistantWho, t } from "../views/words.ts";
import { bookedText, cancelledText, offerAsk, offerMove, timesOf, type MeetingJson } from "./meeting.ts";
import { triageAnswer, triageStart, type IntakeState, type TriageStep } from "./triage.ts";

export const CONVERSATION_TASK = "atendimento.conversa";
export const SUBJECT_TASK = "atendimento.assunto";

interface TurnArea {
  id: string;
  nome: string;
  cobre: string | null;
  modulo: string | null;
  /** The area's published script, for its triage (AT-029). */
  script: { id: string; content: unknown } | null;
}

interface TurnColleague {
  id: string;
  name: string;
  oab_uf: string;
  oab_number: string;
  city: string;
  phone: string | null;
  email: string | null;
}

interface ReferableArea {
  law_area: string;
  nome: string;
  cobre: string;
  colegas: TurnColleague[];
}

interface TurnMeeting {
  open: (MeetingJson & { lawyer_mode: MeetingJson["mode"]; lawyer_link: string | null }) | null;
  next: MeetingJson | null;
  offer: { lawyer_id: string; lawyer: string | null; is_case_lawyer: boolean; times: MeetingJson["offered"] } | null;
  case_id: string | null;
}

export interface TurnTarget {
  meeting: TurnMeeting;
  intake: IntakeState | null;
  treatment: "voce" | "senhor";
  /** The firm's own words of the messages OneJur writes (AT-026). */
  words: Record<string, string>;
  org_id: string;
  firm: string;
  attendant: string | null;
  referable: ReferableArea[];
  profile_name: string | null;
  wa_id: string;
  person: { id: string; first_name: string } | null;
  cases: TurnCase[];
  areas: TurnArea[];
  /** The firm's open vacancies (TR-072): who writes about one goes to its selection, never to the funnel. */
  vacancies?: { id: string; titulo: string }[];
  /** The candidacy this conversation (or its number) already made on an open vacancy. */
  candidate?: { id: string; vaga: string } | null;
  open_case_mode: "auto" | "sampled" | "approval" | null;
  messages: { de: "pessoa" | "onejur" | "escritorio"; texto: string }[];
  newest: string | null;
  /** An audio the person sent a moment ago is still being fetched or heard: the turn waits for it. */
  waiting_audio?: boolean;
  /**
   * The firm said how it works and approved its profile (AT-027, the owner, 2026-11-20): before that OneJur serves no one
   * new. Absent (the attendant's test phone): ready.
   */
  firm_ready?: boolean;
  /** OneJur already answered in this conversation: who it was serving goes on being served. */
  onejur_spoke?: boolean;
}

/** A case of the person as the turn reads it; for the number the client registered, what their link shows (AT-031). */
export interface TurnCase {
  numero: number;
  area: string | null;
  etapa: string;
  link_enviado: boolean;
  cadastrado?: boolean;
  link?:
    | (ClientFacts & {
        lawyer: string | null;
        lawsuits: {
          cnj: string;
          court_name: string;
          comarca: string | null;
          unit: string | null;
          class_name: string | null;
          filed_on: string | null;
        }[];
      })
    | null;
}

const dayBr = (iso: string): string => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};

/**
 * The person's cases as the model reads them (AT-031): for the number the client registered, what their link shows of
 * each (`o_que_o_link_mostra`: how the case is, in the words the link uses, its lawyer while still of the firm and its
 * lawsuits with the court, the comarca, the unit, the class and the day filed); for any other number, only that the
 * case exists, never how it is. Never the link's addresses. The hearings and the movements join with F6.
 */
export function casesForModel(cases: TurnCase[]): Record<string, unknown>[] {
  return cases.map((c) => {
    const base = { numero: c.numero, area: c.area, etapa: c.etapa, link_enviado: c.link_enviado };
    if (!c.cadastrado || !c.link) return base;
    return {
      ...base,
      o_que_o_link_mostra: {
        etapa: t(`turn.now.${clientNow(c.link)}`),
        advogado: c.link.lawyer,
        processos: c.link.lawsuits.map((l) => ({
          numero: formatCnj(l.cnj) ?? l.cnj,
          tribunal: l.court_name,
          comarca: l.comarca,
          vara: l.unit,
          classe: l.class_name,
          distribuido_em: l.filed_on ? dayBr(l.filed_on) : null,
        })),
      },
    };
  });
}

export interface TurnResult {
  seen_until: string | null;
  path: "new" | "case" | "team" | "referred" | "triage" | "vacancy";
  reply: string | null;
  reply_mode: "send" | "draft";
  draft_why?: "approval" | "publicity";
  call_team: string | null;
  open_case?: { area_id: string; summary: string | null; name?: string; case_type?: string | null; script_id?: string };
  link_text?: string;
  refer?: { colleague_id: string; law_area: string; chosen_by: "city" | "state" | "first"; fallback: string };
  meeting?: Record<string, unknown>;
  area_intake?: IntakeState | null;
  /** The vacancy the person applies to in the conversation (TR-072), and why a person is called if it closed. */
  candidate?: { vacancy_id: string; fallback: string };
  /** The area of the firm's own the turn read as a new subject, which the Funil follows (F12, MK-003). */
  subject_area?: string;
  /** How the subject's triage ended: the firm declined it, the person said "Agora não", a person was called. */
  subject_end?: "declined" | "not_now" | "team";
  /** Who the person said referred the firm to them, by name (MK-033): the conversation keeps the first said. */
  referred_by?: string;
}

/**
 * The name the reading of the subject says referred the person (MK-033), on one line: none when it is shorter than two
 * characters or longer than 120, has no letter, or is a mark of the masking ("[nome 1]"), which names nobody.
 */
export function referredName(said: string): string | null {
  const name = said.replace(/[\p{Cc}\s]+/gu, " ").trim();
  if (name.length < 2 || name.length > 120 || /[[\]]/u.test(name) || !/\p{L}/u.test(name)) return null;
  return name;
}

/** A message the person sent with no words (a file, a picture): the turn reads it as "[document]" and the like. */
const NO_WORDS = /^\[[a-z]+\]$/u;

/**
 * Who writes about a vacancy (parity TR-072), with no AI beyond the subject's reading: the vacancy the reading named,
 * or the only one open, makes the person its candidate and asks the résumé here; with several open and none named,
 * OneJur asks which, by their titles. A conversation that already applied is never asked again: a file goes to the
 * card by itself, and words call a person of the firm.
 */
export function vacancyTurn(
  target: Pick<TurnTarget, "vacancies" | "candidate" | "messages">,
  base: Omit<TurnResult, "path">,
  named: string,
): TurnResult {
  const open = target.vacancies ?? [];
  const index = /^v(\d+)$/u.exec(named)?.[1];
  const chosen = index ? open[Number(index) - 1] : open.length === 1 ? open[0] : undefined;
  if (chosen) {
    return {
      ...base,
      path: "vacancy",
      reply: t("turn.vacancy", { vacancy: chosen.titulo }),
      reply_mode: "send",
      candidate: { vacancy_id: chosen.id, fallback: t("turn.reason_vacancy_closed") },
    };
  }
  return {
    ...base,
    path: "new",
    reply: t("turn.vacancy_which", { vacancies: open.map((v) => v.titulo).join(", ") }),
    reply_mode: "send",
  };
}

/** A later turn of a conversation that applied to a vacancy: words call a person; a file alone waits on the card. */
export function candidateTurn(
  target: Pick<TurnTarget, "candidate" | "messages">,
  base: Omit<TurnResult, "path">,
): TurnResult {
  const said =
    [...target.messages]
      .reverse()
      .find((m) => m.de === "pessoa")
      ?.texto.trim() ?? "";
  return {
    ...base,
    path: "vacancy",
    call_team:
      said === "" || NO_WORDS.test(said) ? null : t("turn.reason_candidate", { vacancy: target.candidate?.vaga ?? "" }),
  };
}

/**
 * A meeting with a lawyer in a client's turn (parity AT-032). First, without the AI: the client's choice among the times
 * offered (the row tapped, its number while the offer is OneJur's last message, or the time in their words) books it,
 * and "Outro horário" passes it to a person. Then what the AI marked: a meeting asked (stopping the case or not) gets the
 * free times of a lawyer, or a person when nobody has one; another time for the meeting set offers new times while the
 * set one stays; calling it off cancels it. The times are the system's, never the AI's.
 */
function meetingByChoice(target: TurnTarget, base: Omit<TurnResult, "path">, now: Date): TurnResult | null {
  const open = target.meeting.open;
  if (open?.status !== "offered") return null;
  const said = [...target.messages].reverse().find((m) => m.de === "pessoa")?.texto ?? "";
  const last = [...target.messages].reverse().find((m) => m.de !== "pessoa");
  const offerLast = last?.de === "onejur" && isOfferMessage(last.texto);
  const chosen = chosenTime(said, timesOf(open.offered), offerLast);
  if (chosen?.kind === "time") {
    return {
      ...base,
      path: "case",
      reply: bookedText(
        {
          startsAt: chosen.startsAt,
          lawyer: open.lawyer,
          mode: open.lawyer_mode,
          link: open.lawyer_link,
          paused: open.paused,
        },
        Boolean(open.case_id),
        now,
      ),
      meeting: { act: "book", meeting_id: open.id, starts_at: chosen.startsAt, fallback: t("meeting.call_failed") },
    };
  }
  if (chosen?.kind === "other") {
    return {
      ...base,
      path: "case",
      reply: t("meeting.to_person_other"),
      meeting: { act: "other", meeting_id: open.id, call_team: t("meeting.call_other") },
    };
  }
  return null;
}

function meetingByMark(target: TurnTarget, mark: string, subject: string): Partial<TurnResult> | null {
  const { open, next, offer, case_id } = target.meeting;
  const blocks = mark === "marcar_e_parar";
  if ((mark === "marcar" || blocks) && !open && !next) {
    if (offer) {
      return {
        reply: offerAsk(timesOf(offer.times), offer.lawyer, offer.is_case_lawyer, blocks),
        meeting: {
          act: "offer",
          case_id,
          lawyer_id: offer.lawyer_id,
          times: offer.times,
          blocks,
          subject,
          fallback: t("meeting.call_no_time"),
        },
      };
    }
    return {
      reply: blocks ? t("meeting.to_person_paused", { pause: t("meeting.pause") }) : t("meeting.to_person"),
      meeting: { act: "to_person", case_id, blocks, subject, call_team: t("meeting.call_no_time") },
    };
  }
  if (mark === "remarcar" && next?.starts_at) {
    if (offer) {
      return {
        reply: offerMove(timesOf(offer.times), offer.lawyer, next.starts_at),
        meeting: {
          act: "offer",
          case_id,
          lawyer_id: offer.lawyer_id,
          times: offer.times,
          blocks: next.blocks,
          subject,
          replaces_id: next.id,
          fallback: t("meeting.call_no_time"),
        },
      };
    }
    return {
      reply: t("meeting.to_person_other"),
      meeting: { act: "to_person", case_id, blocks: false, subject, call_team: t("meeting.call_other") },
    };
  }
  if (mark === "desmarcar") {
    const which = open ?? next;
    if (!which) return { reply: t("meeting.nothing_to_cancel") };
    return {
      reply: cancelledText(which),
      meeting: { act: "cancel", meeting_id: which.id, call_team: t("meeting.call_cancelled_paused") },
    };
  }
  return null;
}

/**
 * The words of a turn, said as the firm (never OneJur's name to a client): the firm's own text of a message where it
 * wrote one (AT-026), else the platform's, from the catalog.
 */
function sayOf(words: Record<string, string>) {
  const own = (key: string, values: Record<string, string>, platform: () => string) => {
    const body = words[key];
    if (!body) return platform();
    try {
      return fill(body, values);
    } catch {
      return platform();
    }
  };
  return {
    greeting: (firm: string, attendant: string | null) => {
      const who = assistantWho(firm, attendant);
      return own("greeting", { who }, () => t("turn.greeting", { who }));
    },
    opened: () => own("case_opened", {}, () => t("turn.opened")),
    link: () => own("link_steps", {}, () => t("turn.link")),
    team: () => own("called_person", {}, () => t("turn.team")),
    referral: (values: Record<string, string>) => own("colleague_referral", values, () => t("turn.referral", values)),
    notNow: () => own("not_now", {}, () => t("triage.not_now")),
  };
}
type Say = ReturnType<typeof sayOf>;

/**
 * Whoever OneJur never spoke to in a conversation reads first who speaks for the firm (the review of 2026-12-17,
 * atendimento-31): "Olá. Aqui é {who}." opens the first answer on every path, the call of a person, a referral and a
 * refusal included, unless the answer already says who speaks (the greeting, the start of a triage).
 */
export function withOpening(
  reply: string | null,
  target: Pick<TurnTarget, "firm" | "attendant" | "messages" | "onejur_spoke">,
): string | null {
  if (!reply) return reply;
  const spoke = target.onejur_spoke ?? target.messages.some((message) => message.de === "onejur");
  if (spoke) return reply;
  const who = assistantWho(target.firm, target.attendant);
  if (reply.includes(who)) return reply;
  return `${t("triage.opening", { who })} ${reply}`;
}

const decided = (output: Record<string, unknown>, key: string) =>
  typeof output[key] === "string" ? (output[key] as string).trim() : "";

/** A step of the triage as the turn applies it: its words, its state, and the case it opens or the person it calls. */
function triageResult(
  target: TurnTarget,
  base: Omit<TurnResult, "path">,
  areaId: string,
  step: TriageStep,
  say: Say,
): TurnResult {
  const area = target.areas.find((a) => a.id === areaId);
  if (step.openCase) {
    if (target.open_case_mode !== "auto") {
      return {
        ...base,
        path: "team",
        reply: step.reply ? say.team() : null,
        area_intake: null,
        call_team: t("triage.call_open_approval", { area: area?.nome ?? "" }),
        subject_end: "team",
      };
    }
    return {
      ...base,
      path: "case",
      reply: target.words?.case_opened ? say.opened() : step.reply,
      area_intake: null,
      open_case: {
        area_id: areaId,
        summary: null,
        name: step.openCase.name,
        case_type: step.openCase.caseType,
        script_id: step.openCase.scriptId,
      },
      link_text: say.link(),
    };
  }
  const end = step.callTeam ? "team" : step.end;
  return {
    ...base,
    path: step.callTeam ? "team" : "triage",
    reply: step.reply,
    area_intake: step.state,
    call_team: step.callTeam ?? null,
    ...(end ? { subject_end: end } : {}),
  };
}

/**
 * What the turn decides on what it read, with one call of the AI at most: the same for a real conversation and for the
 * attendant's test phone (AT-038), whose runs are recorded about the test and never wait for a person.
 */
export async function decideTurn(
  ctx: Parameters<Handler>[0],
  target: TurnTarget,
  subject: { type: "conversation" | "attendant_test"; id: string },
): Promise<TurnResult> {
  const id = subject.id;
  const base = { seen_until: target.newest, call_team: null, reply: null, reply_mode: "send" as const };
  const say = sayOf(target.words ?? {});
  let result: TurnResult;

  const chosen = target.person && target.cases.length > 0 ? meetingByChoice(target, base, new Date()) : null;
  const intake = !target.person && target.intake && target.intake.etapa !== "fim" ? target.intake : null;
  const intakeArea = intake ? target.areas.find((a) => a.id === intake.area_id) : undefined;
  // Someone new, before the firm said how it works and approved its profile: OneJur does not answer, and the team
  // reads why on the conversation (AT-027). Who OneJur was serving, a client of the firm, a triage under way and a
  // candidacy go on.
  const someoneNew = !target.person && !intake && !target.candidate && target.onejur_spoke !== true;
  if (chosen) {
    result = chosen;
  } else if (target.firm_ready === false && someoneNew) {
    result = { ...base, path: "team", call_team: t("turn.reason_firm_not_ready") };
  } else if (!target.person && target.candidate) {
    result = candidateTurn(target, base);
  } else if (intake && intakeArea) {
    // A triage by an area's script under way (AT-029): the client's reply is its next answer.
    const said = [...target.messages].reverse().find((m) => m.de === "pessoa")?.texto ?? "";
    const step = await triageAnswer(ctx, {
      orgId: target.org_id,
      conversation: id,
      state: intake,
      area: intakeArea,
      treatment: target.treatment,
      said,
      messages: target.messages.slice(-6),
      notNow: say.notNow(),
      subjectType: subject.type,
    });
    result = triageResult(target, base, intake.area_id, step, say);
  } else if (target.person && target.cases.length > 0) {
    const { open, next } = target.meeting;
    const run = await runForJob(ctx, {
      orgId: target.org_id,
      task: CONVERSATION_TASK,
      input: {
        escritorio: target.firm,
        passageiro: { primeiro_nome: target.person.first_name },
        casos: casesForModel(target.cases),
        // What the AI reads of the meetings: the one set and the times offered (AT-032).
        ...(next?.starts_at ? { reuniao_marcada: { quando: momentWords(next.starts_at), com: next.lawyer } } : {}),
        ...(open?.status === "offered"
          ? { horarios_oferecidos: timesOf(open.offered).map((time) => timeLabel(time.startsAt)) }
          : {}),
        mensagens: target.messages,
      },
      subjectType: subject.type,
      subjectId: id,
      requestedBy: null,
    });
    if (run.kind !== "finished" && run.kind !== "replayed") {
      result = { ...base, path: "team", call_team: t("turn.reason_failed") };
    } else {
      const reply = decided(run.output, "resposta");
      const callTeam = decided(run.output, "chamar_pessoa");
      const meeting = decided(run.output, "reuniao");
      const flagged = reply ? checkMessage(reply).length > 0 : false;
      const held = Boolean(run.approval) || Boolean(run.shadow);
      const met =
        meeting && meeting !== "nao" ? meetingByMark(target, meeting, decided(run.output, "motivo_reuniao")) : null;
      result = met
        ? {
            ...base,
            path: "case",
            reply: met.reply ?? null,
            reply_mode: "send",
            call_team: callTeam || null,
            ...(met.meeting ? { meeting: met.meeting } : {}),
          }
        : {
            ...base,
            path: callTeam || (meeting && meeting !== "nao") ? "team" : "case",
            reply: reply || null,
            reply_mode: flagged || held ? "draft" : "send",
            draft_why: flagged ? "publicity" : "approval",
            call_team: callTeam || (meeting && meeting !== "nao") ? callTeam || t("turn.reason_lawyer") : null,
          };
    }
  } else {
    // The firm's areas, then the areas it does not serve where it registered colleagues (AT-028), keyed in one list.
    const keys = [
      ...target.areas.map((area) => ({ nome: area.nome, cobre: area.cobre })),
      ...target.referable.map((area) => ({ nome: area.nome, cobre: area.cobre })),
    ].map((area, index) => ({ chave: `a${index + 1}`, ...area }));
    const run = await runForJob(ctx, {
      orgId: target.org_id,
      task: SUBJECT_TASK,
      input: {
        escritorio: target.firm,
        areas: keys,
        vagas: (target.vacancies ?? []).map((vacancy, index) => ({ chave: `v${index + 1}`, titulo: vacancy.titulo })),
        mensagens: target.messages,
      },
      subjectType: subject.type,
      subjectId: id,
      requestedBy: null,
    });
    if (run.kind !== "finished" && run.kind !== "replayed") {
      result = { ...base, path: "team", call_team: t("turn.reason_subject_failed") };
    } else {
      const subject = decided(run.output, "assunto");
      const areaKey = decided(run.output, "area");
      const summary = decided(run.output, "resumo") || null;
      const sure = decided(run.output, "certeza") === "alta";
      const index = /^a(\d+)$/u.exec(areaKey)?.[1];
      const at = index ? Number(index) - 1 : -1;
      const area = at >= 0 ? target.areas[at] : undefined;
      const referable = at >= target.areas.length ? target.referable[at - target.areas.length] : undefined;
      const choice =
        referable && sure
          ? chooseColleague(
              referable.colegas.map((colleague) => ({ ...colleague, state: colleague.oab_uf })),
              { city: decided(run.output, "cidade") || null, whatsapp: target.wa_id },
            )
          : null;
      if (subject === "cumprimento") {
        result = { ...base, path: "new", reply: say.greeting(target.firm, target.attendant) };
      } else if (subject === "vaga" && (target.vacancies ?? []).length > 0) {
        result = vacancyTurn(target, base, decided(run.output, "vaga"));
      } else if (subject === "area" && referable && choice) {
        const colleague = choice.colleague;
        result = {
          ...base,
          path: "referred",
          reply: say.referral({
            area: referable.nome,
            name: colleague.name,
            oab: formatOab({ uf: colleague.oab_uf, number: colleague.oab_number }),
            city: colleague.city,
            contact: colleague.phone ? formatPhoneBr(colleague.phone) : (colleague.email ?? ""),
          }),
          refer: {
            colleague_id: colleague.id,
            law_area: referable.law_area,
            chosen_by: choice.chosenBy,
            fallback: t("turn.reason_referral"),
          },
        };
      } else if (subject === "area" && sure && area && !area.modulo && area.script) {
        // An area with a published script: its triage begins (AT-029), and the Funil follows the subject (F12).
        const step = triageStart(
          area,
          target.treatment,
          t("triage.opening", { who: assistantWho(target.firm, target.attendant) }),
        );
        result = {
          ...(step
            ? triageResult(target, base, area.id, step, say)
            : {
                ...base,
                path: "team" as const,
                reply: say.team(),
                call_team: summary ?? t("turn.reason_other"),
                subject_end: "team" as const,
              }),
          subject_area: area.id,
        };
      } else if (subject === "area" && sure && area && !area.modulo && target.open_case_mode === "auto") {
        result = {
          ...base,
          path: "case",
          reply: say.opened(),
          open_case: { area_id: area.id, summary },
          link_text: say.link(),
          subject_area: area.id,
        };
      } else if (subject === "area" && sure && area && !area.modulo) {
        // An area of the firm's own where a person opens the case: the team is called, and the Funil follows it.
        result = {
          ...base,
          path: "team",
          reply: say.team(),
          call_team: summary ?? t("turn.reason_other"),
          subject_area: area.id,
          subject_end: "team",
        };
      } else {
        result = {
          ...base,
          path: "team",
          reply: say.team(),
          call_team: summary ?? t("turn.reason_other"),
        };
      }
      // Who referred the firm, when the person said the name (MK-033): never of a candidate nor of what is no client's.
      const referred = referredName(decided(run.output, "indicado_por"));
      if (referred && subject !== "vaga" && subject !== "nao_juridico") result = { ...result, referred_by: referred };
    }
  }
  return { ...result, reply: withOpening(result.reply, target) };
}

export const turn: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: TurnTarget | null }[]>`select worker.turn_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  // What the person said in an audio a moment ago is read with the rest: its transcript wakes the turn when it comes,
  // and the database stops the wait three minutes after the audio.
  if (target.waiting_audio) throw new DeferError("audio_heard_soon", new Date(Date.now() + 8_000));
  const result = await decideTurn(ctx, target, { type: "conversation", id });
  return async (tx) => {
    const [done] = await tx<{ r: { done: string } }[]>`
      select worker.turn_apply(${id}::uuid, ${tx.json(result as never)}::jsonb, ${appOrigin()}) as r`;
    ctx.log("turn_applied", { done: done?.r.done ?? null, path: result.path, mode: result.reply_mode });
  };
};
