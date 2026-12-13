// The pieces of the case (parity IA-050): the petition OneJur writes for each planned lawsuit, said as OneJur's work
// (being written, rewritten at a lawyer's request, approved by OneJur where the firm lets it, issued on the firm's
// paper), and what waits for a lawyer first: a version to read, with what the AI asked to check, the sources the
// library does not answer for, what is left to complete and the marks the AI left, the text, and the acts (approve
// the version on screen, ask a new one, write one by hand); a piece that could not be written, with why; an issue that
// lacked a fact of the lawsuit. Its own read: when it fails, only this card says so.
import { NotePencilIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  casesDay as day,
  casesHas as has,
  casesRefusals,
  casesWords as t,
  readCasePieces,
  type CasePiece,
  type CasosKey,
} from "../../../../../domains/casos/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { objectStore } from "../../../../../infra/storage.ts";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import { discardPieceAction, reopenPieceAction, waiveFactsAction } from "./actions.ts";
import {
  PieceActions,
  PieceAssume,
  PieceFill,
  PieceStart,
  type AssumeWords,
  type FillWords,
  type PieceWords,
} from "./piece-actions.tsx";

const OPEN_SECONDS = 600;
const STATUS_TONE: Record<CasePiece["status"], Tone> = {
  discarded: "neutral",
  writing: "primary",
  review: "warning",
  approved: "primary",
  issued: "success",
  failed: "warning",
};

const word = (key: string): string | null => (has(key) ? t(key as CasosKey) : null);

function words(): PieceWords {
  return {
    edit: t("piece.edit"),
    editLabel: t("piece.edit_label"),
    saveText: t("piece.save_text"),
    savedText: t("piece.saved_text"),
    revise: t("piece.revise"),
    reviseLabel: t("piece.revise_label"),
    reviseHint: t("piece.revise_hint"),
    reviseSend: t("piece.revise_send"),
    revised: t("piece.revised"),
    approve: t("piece.approve"),
    approved: t("piece.approved_now"),
    blocked: t("piece.blocked"),
    request: t("piece.request"),
    requested: t("piece.requested"),
    again: t("piece.again"),
    working: t("piece.working"),
    cancel: t("piece.cancel"),
    failed: t("error.failed"),
    errors: casesRefusals([
      "not_allowed",
      "not_in_visit",
      "piece_not_found",
      "piece_not_revisable",
      "piece_note",
      "piece_not_in_review",
      "piece_version_changed",
      "piece_blocked",
      "lawsuit_not_found",
    ]),
  };
}

const ACT_ERRORS = [
  "not_allowed",
  "not_in_visit",
  "piece_not_found",
  "piece_not_revisable",
  "piece_note",
  "piece_not_in_review",
  "piece_version_changed",
  "piece_source_unreadable",
  "piece_sources_changed",
] as const;

function fillWords(): FillWords {
  return {
    title: t("piece.fill_title"),
    fill: t("piece.fill"),
    filled: t("piece.filled"),
    askOne: t("piece.ask_one"),
    asked: t("piece.revised"),
    askNote: t("piece.ask_one_note"),
    times: t("piece.gap_times", { times: "{times}" }),
    working: t("piece.working"),
    failed: t("error.failed"),
    errors: casesRefusals([...ACT_ERRORS]),
  };
}

function assumeWords(): AssumeWords {
  return {
    title: t("piece.assume_title"),
    line: t("piece.assume_line"),
    confirm: t("piece.assume_confirm"),
    assume: t("piece.assume"),
    assumed: t("piece.assumed_now"),
    working: t("piece.working"),
    failed: t("error.failed"),
    errors: casesRefusals([...ACT_ERRORS]),
  };
}

function Dot({ children }: { children: string }) {
  return (
    <li className="text-text-primary flex items-start gap-2 text-sm">
      <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
      {children}
    </li>
  );
}

async function Piece({ caseId, piece, canWrite }: { caseId: string; piece: CasePiece; canWrite: boolean }) {
  const current = piece.current;
  const reading = current?.reading;
  // Sources a lawyer took on for this version are theirs to answer for: no longer said as missing (IA-041).
  const uncovered = current?.assumed ? [] : (reading?.citations.filter((c) => !c.covered) ?? []);
  const covered = reading?.citations.filter((c) => c.covered) ?? [];
  let open: string | null = null;
  if (piece.file) {
    const signed = await objectStore(piece.file.bucket)
      .signDownload(piece.file.path, OPEN_SECONDS, piece.file.name)
      .catch(() => null);
    open = signed?.ok ? signed.url : null;
  }
  const state =
    piece.status === "writing"
      ? piece.revise_note
        ? t("piece.state.rewriting")
        : t("piece.state.writing")
      : piece.status === "review"
        ? t("piece.state.review", { version: piece.version })
        : piece.status === "approved"
          ? piece.issue_missing
            ? t("piece.state.issue_missing")
            : t("piece.state.issuing")
          : piece.status === "issued"
            ? t("piece.state.issued", { day: day(piece.issued_at ?? piece.updated_at) })
            : piece.status === "discarded"
              ? t("piece.state.discarded", { name: piece.discarded_by ?? "", reason: piece.discarded_reason ?? "" })
              : (word(`piece.failure.${piece.failure}`) ?? t("piece.failure.gave_up"));
  return (
    <li className="border-grey-100 flex flex-col gap-3 border-t pt-4 first:border-t-0 first:pt-0">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary font-semibold">{t("piece.kind.peticao")}</span>
        <Chip tone={STATUS_TONE[piece.status]}>{t(`piece.status.${piece.status}`)}</Chip>
        {current ? <Chip>{t("piece.version", { version: current.number })}</Chip> : null}
      </span>
      <p role="status" className="text-text-primary m-0 text-sm">
        {state}
      </p>
      {piece.asked_client && piece.status === "review" ? (
        <p className="text-text-secondary-dark m-0 text-sm">{t("piece.asked_client")}</p>
      ) : null}
      {piece.status === "failed" && piece.failure === "no_model" ? (
        <Link href="/biblioteca#do-documento" className="text-primary text-sm font-semibold">
          {t("piece.go_library")}
        </Link>
      ) : null}
      {piece.approved_at && piece.status !== "writing" ? (
        <span className="text-text-muted text-xs">
          {piece.approved_alone
            ? t("piece.approved_alone", { version: piece.approved_version ?? 0, day: day(piece.approved_at) })
            : t("piece.approved_by", {
                name: piece.approved_by ?? "",
                version: piece.approved_version ?? 0,
                day: day(piece.approved_at),
              })}
        </span>
      ) : null}
      {piece.issue_missing && piece.status === "approved" ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {piece.issue_missing.map((code) => (
            <Dot key={code}>{word(`piece.missing.${code}`) ?? code}</Dot>
          ))}
        </ul>
      ) : null}
      {open ? (
        <a href={open} target="_blank" rel="noopener noreferrer" className="text-primary text-sm font-semibold">
          {t("piece.open_pdf")}
        </a>
      ) : null}
      {current && piece.status === "review" ? (
        <>
          <span className="text-text-muted text-xs">
            {current.author === "onejur"
              ? t("piece.written_by_onejur", { day: day(current.created_at) })
              : t("piece.written_by", { name: current.created_by ?? "", day: day(current.created_at) })}
          </span>
          {current.note ? (
            <p className="text-text-secondary-dark m-0 text-sm">{t("piece.asked", { note: current.note })}</p>
          ) : null}
          {reading && reading.blockers.length > 0 ? (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {reading.blockers.map((code) => (
                <Dot key={code}>
                  {code === "unwritable"
                    ? t("piece.blocker.unwritable", { chars: (reading.unwritable ?? []).join(" ") })
                    : (word(`piece.blocker.${code}`) ?? code)}
                </Dot>
              ))}
            </ul>
          ) : null}
          {uncovered.length > 0 ? (
            <div className="flex flex-col gap-1 text-sm">
              <span className="text-text-muted text-xs">{t("piece.uncovered")}</span>
              {uncovered.map((source) => (
                <span key={source.key} className="text-text-primary">
                  {source.label}
                  {source.gap ? ` · ${word(`piece.gap.${source.gap}`) ?? ""}` : ""}
                </span>
              ))}
              <Link href="/biblioteca" className="text-primary text-sm font-semibold">
                {t("piece.go_sources")}
              </Link>
            </div>
          ) : null}
          {reading && reading.gaps.length > 0 ? (
            canWrite ? (
              <PieceFill caseId={caseId} piece={piece.id} body={current.body} gaps={reading.gaps} words={fillWords()} />
            ) : (
              <div className="flex flex-col gap-1 text-sm">
                <span className="text-text-muted text-xs">{t("piece.gaps")}</span>
                {reading.gaps.map((gap) => (
                  <span key={gap.mark} className="text-text-primary">
                    {gap.label || gap.mark}
                  </span>
                ))}
              </div>
            )
          ) : null}
          {canWrite && uncovered.length > 0 && uncovered.every((source) => !source.gap) ? (
            <PieceAssume
              caseId={caseId}
              piece={piece.id}
              version={current.number}
              hash={current.hash}
              sources={uncovered.map((source) => ({ key: source.key, label: source.label }))}
              words={assumeWords()}
            />
          ) : null}
          {current.assumed ? (
            <span className="text-text-muted text-xs">
              {current.assumed.keys.length === 1
                ? t("piece.assumed_one", { name: current.assumed.by ?? "" })
                : t("piece.assumed", { name: current.assumed.by ?? "", count: current.assumed.keys.length })}
            </span>
          ) : null}
          {current.notes.length > 0 ? (
            <div className="flex flex-col gap-1 text-sm">
              <span className="text-text-muted text-xs">{t("piece.notes")}</span>
              {current.notes.map((note) => (
                <span key={note} className="text-text-primary">
                  {note}
                </span>
              ))}
            </div>
          ) : null}
          {(piece.alike ?? []).length > 0 ? (
            <div className="flex flex-col gap-1 text-sm">
              <span className="text-text-muted text-xs">{t("piece.alike")}</span>
              {(piece.alike ?? []).map((other) => (
                <span key={other.piece} className="flex flex-wrap items-center gap-2">
                  <Link href={`/casos/${other.case_id}#pecas`} className="text-primary font-semibold">
                    {t("piece.alike_case", { number: other.case_number, percent: other.percent })}
                  </Link>
                  {other.percent >= 80 ? <Chip tone="warning">{t("piece.alike_high")}</Chip> : null}
                </span>
              ))}
            </div>
          ) : null}
          {covered.length > 0 ? (
            <span className="text-text-muted text-xs">
              {t("piece.covered", { sources: covered.map((c) => c.label).join("; ") })}
            </span>
          ) : null}
        </>
      ) : null}
      {piece.facts ? (
        <div className="flex flex-col gap-1 text-sm">
          <p className="text-text-primary m-0">
            {piece.facts.status === "writing"
              ? t("piece.facts.writing")
              : piece.facts.status === "ready"
                ? t("piece.facts.ready", { day: day(piece.facts.ready_at ?? piece.updated_at) })
                : piece.facts.status === "confirmed"
                  ? t("piece.facts.confirmed", {
                      version: piece.facts.version,
                      day: day(piece.facts.answered_at ?? piece.updated_at),
                    })
                  : piece.facts.status === "corrected"
                    ? t("piece.facts.corrected", { note: piece.facts.client_note ?? "" })
                    : piece.facts.status === "waived"
                      ? t("piece.facts.waived", {
                          name: piece.facts.waived_by ?? "",
                          reason: piece.facts.waived_reason ?? "",
                        })
                      : t("piece.facts.failed")}
          </p>
          {piece.facts.body && piece.facts.status !== "waived" ? (
            <details>
              <summary className="text-text-secondary-dark cursor-pointer">{t("piece.facts.read")}</summary>
              <div className="border-grey-100 text-text-primary mt-2 rounded-lg border p-3 whitespace-pre-wrap">
                {piece.facts.body}
              </div>
            </details>
          ) : null}
        </div>
      ) : null}
      {canWrite &&
      (piece.status === "review" || piece.status === "approved") &&
      piece.facts?.status !== "waived" &&
      piece.facts?.status !== "confirmed" ? (
        <span>
          <ConfirmButton
            variant="text"
            act={{
              key: `dispensar-${piece.id}`,
              label: t("piece.waive"),
              title: t("piece.waive"),
              line: t("piece.waive_hint"),
              confirm: t("piece.waive_confirm"),
              note: { label: t("piece.waive_reason"), minLength: 4, maxLength: 500 },
              run: waiveFactsAction.bind(null, caseId, piece.id),
            }}
            words={{
              back: t("piece.cancel"),
              confirm: t("piece.waive_confirm"),
              save: t("piece.waive_confirm"),
              working: t("piece.working"),
              failed: t("error.failed"),
              errors: casesRefusals(["not_allowed", "not_in_visit", "piece_not_found", "waive_reason"]),
            }}
          />
        </span>
      ) : null}
      {current && piece.status !== "writing" ? (
        <details className="text-sm">
          <summary className="text-text-primary cursor-pointer font-semibold">{t("piece.read_text")}</summary>
          <div className="border-grey-100 text-text-primary mt-2 rounded-lg border p-4 whitespace-pre-wrap">
            {current.body}
          </div>
        </details>
      ) : null}
      {canWrite && current && (piece.status === "review" || piece.status === "approved") && !piece.file_id ? (
        <PieceActions
          caseId={caseId}
          piece={piece.id}
          version={current.number}
          hash={current.hash}
          body={current.body}
          blocked={(reading?.blockers.length ?? 0) > 0}
          canApprove={piece.status === "review"}
          canRevise
          words={words()}
        />
      ) : null}
      {canWrite && (piece.status === "failed" || piece.status === "discarded") ? (
        <PieceStart caseId={caseId} lawsuit={null} piece={piece.id} words={words()} />
      ) : null}
      {canWrite && piece.status !== "issued" && piece.status !== "discarded" ? (
        <span className="flex flex-wrap items-center gap-3">
          {piece.status === "approved" && !piece.file_id ? (
            <ConfirmButton
              variant="text"
              act={{
                key: `reabrir-${piece.id}`,
                label: t("piece.reopen"),
                title: t("piece.reopen"),
                line: t("piece.reopen_hint"),
                confirm: t("piece.reopen_confirm"),
                run: reopenPieceAction.bind(null, caseId, piece.id),
              }}
              words={{
                back: t("piece.cancel"),
                confirm: t("piece.reopen_confirm"),
                save: t("piece.reopen_confirm"),
                working: t("piece.working"),
                failed: t("error.failed"),
                errors: casesRefusals(["not_allowed", "not_in_visit", "piece_not_found", "piece_not_reopenable"]),
              }}
            />
          ) : null}
          <ConfirmButton
            variant="text"
            act={{
              key: `desistir-${piece.id}`,
              label: t("piece.discard"),
              title: t("piece.discard"),
              line: t("piece.discard_hint"),
              confirm: t("piece.discard_confirm"),
              note: { label: t("piece.discard_reason"), minLength: 4, maxLength: 500 },
              run: discardPieceAction.bind(null, caseId, piece.id),
            }}
            words={{
              back: t("piece.cancel"),
              confirm: t("piece.discard_confirm"),
              save: t("piece.discard_confirm"),
              working: t("piece.working"),
              failed: t("error.failed"),
              errors: casesRefusals([
                "not_allowed",
                "not_in_visit",
                "piece_not_found",
                "piece_not_discardable",
                "discard_reason",
              ]),
            }}
          />
        </span>
      ) : null}
    </li>
  );
}

export async function PiecesCard({ caseId, claims }: { caseId: string; claims: Claims }) {
  const read = await readCasePieces(claims, caseId).catch(() => undefined);
  if (read === undefined) return <CardFailed title={t("piece.card_title")} what={t("piece.card_what")} />;
  if (read === null || (read.pieces.length === 0 && read.unstarted.length === 0)) return null;
  return (
    <Card id="pecas">
      <CardTitle icon={<NotePencilIcon size={22} aria-hidden />} hint={t("piece.card_hint")}>
        {t("piece.card_title")}
      </CardTitle>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {read.pieces.map((piece) => (
          <Piece key={piece.id} caseId={caseId} piece={piece} canWrite={read.can_write} />
        ))}
        {read.unstarted.map((lawsuit) => (
          <li
            key={lawsuit.lawsuit_id}
            className="border-grey-100 flex flex-col gap-3 border-t pt-4 first:border-t-0 first:pt-0"
          >
            <span className="text-text-primary font-semibold">{t("piece.kind.peticao")}</span>
            <p className="text-text-primary m-0 text-sm">
              {!lawsuit.confirmed
                ? t("piece.waits_plan")
                : !lawsuit.opponent
                  ? t("piece.waits_opponent")
                  : t("piece.waits_account")}
            </p>
            {read.can_write && lawsuit.confirmed && lawsuit.opponent ? (
              <PieceStart caseId={caseId} lawsuit={lawsuit.lawsuit_id} piece={null} words={words()} />
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}
