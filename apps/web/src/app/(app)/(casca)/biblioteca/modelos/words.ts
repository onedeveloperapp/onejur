// The words and the choices of a model's form (parity IA-053), said on the server from the library's catalog and the
// read of the library: what a model writes, the kinds of lawsuit, the kinds of piece, the firm's areas and, once a
// module is chosen, its problems.
import { MODEL_DOCUMENTS } from "@onejur/rules/modelos";
import {
  bibliotecaHas as has,
  bibliotecaRefusal as refusal,
  bibliotecaWords as t,
  type ModelsView,
} from "../../../../../domains/biblioteca/index.ts";
import type { ModelFormOptions, ModelFormWords } from "./model-form.tsx";

export const MODEL_ERRORS = [
  "not_allowed",
  "not_in_visit",
  "model_document",
  "model_marks",
  "model_name",
  "model_kind",
  "model_piece",
  "model_area",
  "model_module",
  "model_problem",
  "model_body",
  "model_too_long",
  "model_name_in_use",
  "model_too_many",
  "model_not_found",
] as const;

const PROBLEMS = [
  "delay",
  "cancellation",
  "overbooking",
  "missed_connection",
  "downgrade",
  "baggage_lost",
  "baggage_damaged",
  "baggage_delayed",
  "other",
] as const;

/** The words of what a model writes, or null for a document the catalog does not name. */
export function documentWords(document: string): string | null {
  const key = `doc.${document}`;
  return has(key) ? t(key) : null;
}

/** The use of a model in a line: its kind of piece, its kind of lawsuit, its area or its problem. */
export function modelUse(model: {
  piece_kind_name?: string | null;
  proceeding_kind: string | null;
  area_name?: string | null;
  problem?: string | null;
}): string {
  const kind = model.proceeding_kind ? `proceeding.${model.proceeding_kind}` : null;
  const problem = model.problem ? `problem.${model.problem}` : null;
  return [
    model.piece_kind_name ?? null,
    kind && has(kind) ? t(kind) : null,
    model.area_name ?? null,
    problem && has(problem) ? t(problem) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function errorWords(): Record<string, string> {
  return Object.fromEntries(MODEL_ERRORS.map((code) => [code, refusal(code)]));
}

export function formWords(view: ModelsView): ModelFormWords {
  return {
    name: t("models.name"),
    document: t("models.document"),
    kind: t("models.kind"),
    kindAny: t("models.kind_any"),
    pieceKind: t("models.piece_kind"),
    pieceKindPick: t("models.piece_kind_pick"),
    area: t("models.area"),
    areaAny: t("models.area_any"),
    moduleLine: view.module_name ? t("models.module_line", { module: view.module_name }) : null,
    problem: t("models.problem"),
    problemAny: t("models.problem_any"),
    useDefault: t("models.use_default"),
    useDefaultHint: t("models.use_default_hint"),
    useDefaultReplaces: t("models.use_default_replaces", { name: "{name}" }),
    body: t("models.body"),
    bodyHint: t("models.body_hint"),
    marks: t("models.marks"),
    markInsert: t("models.mark_insert", { mark: "{mark}" }),
    marksUnknown: t("models.marks_unknown", { marks: "{marks}" }),
    gaps: t("models.gaps", { gaps: "{gaps}" }),
    laterMarks: t("models.later_marks"),
    save: t("models.save"),
    saving: t("models.saving"),
    savedAt: t("models.saved_at", { time: "{time}" }),
    failed: t("error.failed"),
    leave: { said: t("models.leave_said"), keep: t("models.leave_keep"), leave: t("models.leave_leave") },
    draftFound: t("models.draft_found", { time: "{time}" }),
    draftRestore: t("models.draft_restore"),
    draftDrop: t("models.draft_drop"),
    errors: errorWords(),
  };
}

export function formOptions(view: ModelsView): ModelFormOptions {
  return {
    documents: MODEL_DOCUMENTS.map((value) => ({ value, label: documentWords(value) ?? value })),
    kinds: [
      { value: "juizado", label: t("proceeding.juizado") },
      { value: "comum", label: t("proceeding.comum") },
    ],
    pieceKinds: view.piece_kinds.map((kind) => ({ value: kind.key, label: kind.name })),
    areas: view.areas.map((area) => ({ value: area.id, label: area.name })),
    // The problems are the passenger module's: offered only once that module is chosen.
    problems: view.module === "passageiro" ? PROBLEMS.map((value) => ({ value, label: t(`problem.${value}`) })) : [],
  };
}

/** The module of a page's address, when it is written as a module's key. */
export function chosenModule(params: Record<string, string | string[] | undefined>): string | null {
  return typeof params.modulo === "string" && /^[a-z][a-z0-9_-]{1,39}$/u.test(params.modulo) ? params.modulo : null;
}

/** The library's address, keeping the module chosen. */
export function libraryHref(chosen: string | null): string {
  return chosen ? `/biblioteca?modulo=${encodeURIComponent(chosen)}` : "/biblioteca";
}
