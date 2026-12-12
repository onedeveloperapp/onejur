// OneJur's turn in a conversation (parity AT-019 to AT-022, AT-027), one call of the AI per turn. A person with a case
// is answered by atendimento.conversa; a new contact is read by atendimento.assunto: a subject of an area the firm has,
// read with certainty, opens a case from the conversation (when the firm lets OneJur do it alone, the decision
// open_case_from_chat) and sends the client's link; a greeting is answered in the platform's words; anything else goes
// to the team. An answer of the AI goes out alone only when the firm's decision reply_client lets it and the rules on
// advertising flag nothing; otherwise it waits for a person to press "Enviar".
import { formatOab, formatPhoneBr } from "@onejur/fields";
import { checkMessage } from "@onejur/rules/publicity";
import { chooseColleague } from "@onejur/rules/referral";
import { runForJob } from "../../../infra/ai.ts";
import { appOrigin } from "../../../infra/signatures.ts";
import type { Handler } from "../../../infra/worker/types.ts";
import { assistantWho, t } from "../views/words.ts";

export const CONVERSATION_TASK = "atendimento.conversa";
export const SUBJECT_TASK = "atendimento.assunto";

interface TurnArea {
  id: string;
  nome: string;
  cobre: string | null;
  modulo: string | null;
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

interface TurnTarget {
  org_id: string;
  firm: string;
  attendant: string | null;
  referable: ReferableArea[];
  profile_name: string | null;
  wa_id: string;
  person: { id: string; first_name: string } | null;
  cases: { numero: number; area: string | null; etapa: string; link_enviado: boolean }[];
  areas: TurnArea[];
  open_case_mode: "auto" | "sampled" | "approval" | null;
  messages: { de: "pessoa" | "onejur" | "escritorio"; texto: string }[];
  newest: string | null;
}

interface TurnResult {
  seen_until: string | null;
  path: "new" | "case" | "team" | "referred";
  reply: string | null;
  reply_mode: "send" | "draft";
  draft_why?: "approval" | "publicity";
  call_team: string | null;
  open_case?: { area_id: string; summary: string | null };
  link_text?: string;
  refer?: { colleague_id: string; law_area: string; chosen_by: "city" | "state" | "first"; fallback: string };
}

/** The platform's own words of a turn, said as the firm (never OneJur's name to a client), from the catalog. */
const SAY = {
  greeting: (firm: string, attendant: string | null) => t("turn.greeting", { who: assistantWho(firm, attendant) }),
  opened: () => t("turn.opened"),
  link: () => t("turn.link"),
  team: () => t("turn.team"),
};

const decided = (output: Record<string, unknown>, key: string) =>
  typeof output[key] === "string" ? (output[key] as string).trim() : "";

export const turn: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: TurnTarget | null }[]>`select worker.turn_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const base = { seen_until: target.newest, call_team: null, reply: null, reply_mode: "send" as const };
  let result: TurnResult;

  if (target.person && target.cases.length > 0) {
    const run = await runForJob(ctx, {
      orgId: target.org_id,
      task: CONVERSATION_TASK,
      input: {
        escritorio: target.firm,
        passageiro: { primeiro_nome: target.person.first_name },
        casos: target.cases,
        mensagens: target.messages,
      },
      subjectType: "conversation",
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
      result = {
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
      input: { escritorio: target.firm, areas: keys, vagas: [], mensagens: target.messages },
      subjectType: "conversation",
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
        result = { ...base, path: "new", reply: SAY.greeting(target.firm, target.attendant) };
      } else if (subject === "area" && referable && choice) {
        const colleague = choice.colleague;
        result = {
          ...base,
          path: "referred",
          reply: t("turn.referral", {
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
      } else if (subject === "area" && sure && area && !area.modulo && target.open_case_mode === "auto") {
        result = {
          ...base,
          path: "case",
          reply: SAY.opened(),
          open_case: { area_id: area.id, summary },
          link_text: SAY.link(),
        };
      } else {
        result = {
          ...base,
          path: "team",
          reply: SAY.team(),
          call_team: summary ?? t("turn.reason_other"),
        };
      }
    }
  }
  return async (tx) => {
    const [done] = await tx<{ r: { done: string } }[]>`
      select worker.turn_apply(${id}::uuid, ${tx.json(result as never)}::jsonb, ${appOrigin()}) as r`;
    ctx.log("turn_applied", { done: done?.r.done ?? null, path: result.path, mode: result.reply_mode });
  };
};
