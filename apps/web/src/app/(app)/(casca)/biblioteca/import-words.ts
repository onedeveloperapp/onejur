// What the panel of a model made of a document says of each request (parity IA-055), said on the server from the
// library's catalog: its head, where it stands, the questions, what changed against what was there, what to look at,
// and the words of its acts.
import { changesShown, type ModelCheck } from "@onejur/rules/modelo-de-documento";
import { MODEL_DOCUMENTS } from "@onejur/rules/modelos";
import {
  bibliotecaHas as has,
  bibliotecaRefusal as refusal,
  bibliotecaWords as t,
  type ModelImport,
  type ModelsView,
} from "../../../../domains/biblioteca/index.ts";
import { clock, daysFromToday, shortDay, shownDay } from "../../../../ui/time.ts";
import type { ImportShown, ImportWords } from "./import-panel.tsx";
import { documentWords } from "./modelos/words.ts";

const ERRORS = [
  "not_allowed",
  "not_in_visit",
  "model_document",
  "model_import_limit",
  "model_import_pages",
  "model_import_type",
  "model_import_not_asking",
  "model_import_not_ready",
  "model_import_not_found",
  "model_name",
  "model_name_in_use",
  "model_too_many",
  "model_piece",
  "file_rejected",
  "file_not_sent",
  "file_not_found",
  "storage_unavailable",
  "type_not_allowed",
  "too_large",
  "reservation_expired",
] as const;

export function importWords(): ImportWords {
  return {
    title: t("imports.title"),
    lead: t("imports.lead"),
    expected: t("imports.expected"),
    expectedAny: t("imports.expected_any"),
    choose: t("imports.choose"),
    sending: t("imports.sending"),
    sent: t("imports.sent"),
    wrongType: t("imports.wrong_type"),
    answer: t("imports.answer"),
    answering: t("imports.answering"),
    answerLabel: t("imports.answer_label"),
    answerHint: t("imports.answer_hint"),
    changes: t("imports.changes"),
    before: t("imports.before"),
    after: t("imports.after"),
    removed: t("imports.removed"),
    checks: t("imports.checks"),
    notes: t("imports.notes"),
    name: t("models.name"),
    useDefault: t("models.use_default"),
    useDefaultHint: t("models.use_default_hint"),
    useDefaultReplaces: t("models.use_default_replaces", { name: "{name}" }),
    save: t("models.save"),
    saving: t("models.saving"),
    dismiss: t("imports.dismiss"),
    giveUp: t("imports.give_up"),
    checked: t("imports.checked"),
    seeModel: t("imports.see_model"),
    seeText: t("imports.see_text"),
    steps: {
      sent: t("imports.step_sent"),
      reading: t("imports.step_reading"),
      marking: t("imports.step_marking"),
      ready: t("imports.step_ready"),
    },
    closeLine: t("imports.close_line"),
    failed: t("error.failed"),
    errors: Object.fromEntries(ERRORS.map((code) => [code, refusal(code)])),
  };
}

export const importDocuments = () => MODEL_DOCUMENTS.map((value) => ({ value, label: documentWords(value) ?? value }));

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

function checkWords(check: ModelCheck): string {
  if (check.kind === "person") return t("check.person", { name: check.name });
  if (check.kind === "identifier") return t(`check.${check.identifier}`);
  if (check.kind === "to_complete") return t("check.to_complete");
  return t("check.marks", { marks: check.marks.map((mark) => `[[${mark}]]`).join(", ") });
}

function stateWords(request: ModelImport): string {
  switch (request.status) {
    case "reading":
      return t("imports.state_reading");
    case "marking":
      return t("imports.state_marking");
    case "asking": {
      const count = request.questions?.length ?? 0;
      return count === 1 ? t("imports.state_asking_one") : t("imports.state_asking_many", { count });
    }
    case "ready": {
      const key = `imports.state_ready_${request.held ?? "checks"}`;
      const why = has(key) ? t(key) : t("imports.state_ready_checks");
      const read = request.proposal ? documentWords(request.proposal.document) : null;
      return read ? `${t("imports.read_as", { document: lower(read) })} ${why}` : why;
    }
    case "saved": {
      const name = request.model_name ?? request.proposal?.name ?? "";
      return request.saved_alone ? t("imports.state_saved_alone", { name }) : t("imports.state_saved", { name });
    }
    case "refused": {
      const r = request.refusal;
      // What the marking said the document is, without its own final stop: the sentence ends it.
      const what = (r?.what ?? "").trim().replace(/[.;:,\s]+$/u, "") || t("imports.something_else");
      if (r?.code === "wrong_kind") {
        return t("imports.state_refused_wrong_kind", {
          expected: lower(documentWords(request.expected ?? "") ?? ""),
          what,
        });
      }
      if (r?.code === "missing") {
        const missing = r.missing.map((code) => (has(`missing.${code}`) ? t(`missing.${code}` as never) : code));
        return t("imports.state_refused_missing", { missing: missing.join(", ") });
      }
      return t("imports.state_refused_other_document", { what });
    }
    default: {
      const key = `failure.${request.failure ?? "gave_up"}`;
      return has(key) ? t(key) : t("failure.gave_up");
    }
  }
}

/** Since when the platform's AI has been out, in a sentence: the day said only when it is not today. */
function platformWait(since: string | null): string | null {
  if (!since) return null;
  return daysFromToday(since) === 0
    ? t("imports.platform_wait", { time: clock(since) })
    : t("imports.platform_wait_day", { day: shortDay(since), time: clock(since) });
}

/** Each request as the panel shows it, with whether its model would be the first default of its use. */
export function importsShown(requests: readonly ModelImport[], models: ModelsView, suffix: string): ImportShown[] {
  return requests.map((request) => {
    const proposal = request.proposal;
    const document = documentWords(request.expected ?? "");
    const head = document
      ? t("imports.head", { document, name: request.requested_by ?? "", day: shownDay(request.created_at) })
      : t("imports.head_any", { name: request.requested_by ?? "", day: shownDay(request.created_at) });
    const changes =
      (request.status === "ready" || (request.status === "saved" && request.saved_alone)) &&
      proposal &&
      request.paragraphs
        ? changesShown(request.paragraphs, proposal.changes).map((change) => ({
            where:
              change.from === change.to
                ? t("imports.paragraph", { from: change.from })
                : t("imports.paragraphs", { from: change.from, to: change.to }),
            reason: change.reason,
            before: change.before,
            after: change.after,
          }))
        : [];
    // The firm's default of the same use, which a ticked model takes the place of.
    const current = proposal
      ? models.firm.find(
          (m) =>
            m.is_default &&
            m.id !== request.model_id &&
            m.document === proposal.document &&
            (m.proceeding_kind ?? null) === proposal.proceedingKind &&
            (m.piece_kind ?? null) === proposal.pieceKind &&
            (m.module_key ?? null) === request.module_key &&
            !m.area_id,
        )
      : undefined;
    const firstOfUse = !!proposal && !current;
    return {
      id: request.id,
      status: request.status,
      head,
      state: stateWords(request),
      sentAt:
        daysFromToday(request.created_at) === 0
          ? t("imports.sent_at", { time: clock(request.created_at) })
          : t("imports.sent_on", { day: shortDay(request.created_at), time: clock(request.created_at) }),
      platformWait: platformWait(request.platform_wait_since),
      questions: request.status === "asking" ? (request.questions ?? []) : [],
      changes,
      checks: (request.checks ?? []).map(checkWords),
      notes: request.status === "ready" ? (proposal?.notes ?? []) : [],
      name: proposal?.name ?? "",
      firstOfUse,
      replaces: current?.name ?? null,
      savedAlone: request.status === "saved" && !!request.saved_alone,
      body: request.body,
      modelHref: request.model_id ? `/biblioteca/modelos/${request.model_id}${suffix}` : null,
    };
  });
}
