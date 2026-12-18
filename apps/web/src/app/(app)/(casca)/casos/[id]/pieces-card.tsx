// The pieces of the case (parity IA-050): the petition OneJur writes for each planned lawsuit, said as OneJur's work
// (being written, rewritten at a lawyer's request, approved by OneJur where the firm lets it, issued on the firm's
// paper), and what waits for a lawyer first: a version to read, with what the AI asked to check, the sources the
// library does not answer for, what is left to complete and the marks the AI left, the text, and the acts (approve
// the version on screen, ask a new one, write one by hand); a piece that could not be written, with why; an issue that
// lacked a fact of the lawsuit. Its own read: when it fails, only this card says so. While OneJur waits for the
// client's answers to what the version left to complete, the card says so and offers no review, approval or turn of
// the text it is about to replace; the exception, completing it without the answers, says what that costs first
// (the review of 2026-12-17, caso-9, biblioteca-21). Where no model fits the case, a lawyer sends the petition they
// wrote themselves, in PDF or Word, and OneJur makes it the petition's PDF (the user, 2026-12-17): offered beside
// asking OneJur again, and quietly at the foot of any piece whose lawsuit is not being filed. The proofs and documents
// that go with it are the lawsuit's attachments, several at once, which the filing package takes after the client's
// documents; a file that would take the place of the petition is asked first. Since the review of 2026-12-18: the card's
// head says where the petition stands, and the piece says it in a line of its state; the petition's PDF is a file of its
// own, with its pages and the file it came from, and "Trocar o arquivo da petição" beside it (a proof sent through
// "Enviar outro arquivo" took the petition's place, and the card still said "Petição inicial"); the proofs and documents
// are their own section at the foot, each saying what it repeats (the package takes each file once) or that its upload
// did not finish.
import { DotsThreeVerticalIcon, FilePdfIcon, FileTextIcon, NotePencilIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  casesDay as day,
  casesHas as has,
  casesRefusals,
  casesWords as t,
  readCasePieces,
  type CasePiece,
  type CasosKey,
  type LawsuitAttachment,
} from "../../../../../domains/casos/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { objectStore } from "../../../../../infra/storage.ts";
import { ActsMenu, type ActsWords, type MenuAct } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { StateLine, type StateTone } from "../../../../../ui/state-line.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import { discardPieceAction, removeAttachmentAction, reopenPieceAction, waiveFactsAction } from "./actions.ts";
import { AttachFiles, type AttachWords } from "./attach-files.tsx";
import {
  PieceActions,
  PieceAssume,
  PieceFill,
  PieceStart,
  type AssumeWords,
  type FillWords,
  type PieceWords,
} from "./piece-actions.tsx";
import { SendPetition, type SendPetitionWords } from "./send-petition.tsx";

const OPEN_SECONDS = 600;
const STATUS_TONE: Record<CasePiece["status"], Tone> = {
  discarded: "neutral",
  writing: "primary",
  review: "warning",
  approved: "primary",
  issued: "success",
  failed: "warning",
  receiving: "primary",
};

const word = (key: string): string | null => (has(key) ? t(key as CasosKey) : null);

/** Where a piece stands, as a state: the line under it and, alone in the card, the card's head. */
const PIECE_STATE: Record<CasePiece["status"] | "asked_client", StateTone> = {
  writing: "doing",
  receiving: "doing",
  approved: "doing",
  review: "attention",
  failed: "attention",
  asked_client: "waiting",
  issued: "done",
  discarded: "info",
};
const URGENCY: StateTone[] = ["attention", "failed", "waiting", "doing", "done", "info"];

const pagesOf = (pages: number | null | undefined): string | null =>
  pages ? (pages === 1 ? t("attach.page") : t("attach.pages", { pages })) : null;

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
    approveTitle: t("piece.approve_title", { version: "{version}" }),
    approveLine: t("piece.approve_line"),
    approving: t("piece.approving"),
    approved: t("piece.approved_now"),
    blocked: t("piece.blocked"),
    editTitle: t("piece.edit_title"),
    close: t("piece.close"),
    draftKept: t("piece.draft_kept"),
    versionMoved: t("piece.version_moved", { version: "{version}" }),
    useNew: t("piece.use_new", { version: "{version}" }),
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

function sendWords(): SendPetitionWords {
  return {
    send: t("piece.send"),
    sendOther: t("piece.send_other"),
    label: t("piece.send_label"),
    sending: t("piece.sending"),
    sent: t("piece.sent_now"),
    failed: t("error.failed"),
    replace: t("piece.replace", { name: "{name}" }),
    replaceYes: t("piece.replace_yes"),
    replaceNo: t("piece.replace_no"),
    errors: {
      ...casesRefusals([
        "not_allowed",
        "not_in_visit",
        "lawsuit_not_found",
        "lawsuit_not_planned",
        "piece_filing",
        "name_invalid",
        "too_large",
        "reservation_expired",
        "file_not_found",
        "storage_unavailable",
      ]),
      type_not_allowed: t("piece.send_type"),
      size_invalid: t("piece.send_type"),
    },
  };
}

function attachWords(): AttachWords {
  return {
    attach: t("attach.add"),
    label: t("attach.label"),
    sending: t("attach.sending", { done: "{done}", total: "{total}" }),
    sent: t("attach.sent", { count: "{count}" }),
    sentOne: t("attach.sent_one"),
    failedOne: t("attach.failed_one", { name: "{name}", why: "{why}" }),
    failed: t("error.failed"),
    errors: {
      ...casesRefusals([
        "not_allowed",
        "not_in_visit",
        "lawsuit_not_found",
        "lawsuit_not_planned",
        "piece_filing",
        "attachments_full",
        "name_invalid",
        "too_large",
        "reservation_expired",
        "file_not_found",
        "storage_unavailable",
      ]),
      type_not_allowed: t("attach.type"),
      size_invalid: t("attach.type"),
    },
  };
}

/**
 * The proofs and documents a lawyer attached to a lawsuit, in their order, each opened where it is kept, with what its
 * file holds and, in its "⋯", taking it out; and the way to attach more while the lawsuit is not being filed.
 */
async function Attachments({
  caseId,
  lawsuit,
  attachments,
  canAttach,
}: {
  caseId: string;
  lawsuit: string;
  attachments: LawsuitAttachment[];
  canAttach: boolean;
}) {
  if (attachments.length === 0 && !canAttach) return null;
  const opened = await Promise.all(
    attachments.map(async (a) => {
      if (a.state !== "stored") return null;
      const signed = await objectStore(a.bucket)
        .signDownload(a.path, OPEN_SECONDS, a.name)
        .catch(() => null);
      return signed?.ok ? signed.url : null;
    }),
  );
  const actsWords: ActsWords = {
    back: t("piece.cancel"),
    confirm: t("attach.remove_confirm"),
    save: t("attach.remove_confirm"),
    working: t("piece.working"),
    failed: t("error.failed"),
    errors: casesRefusals(["not_allowed", "not_in_visit", "attachment_not_found", "piece_filing"]),
  };
  return (
    <section className="flex flex-col gap-2">
      {attachments.length > 0 ? (
        <>
          <div className="flex flex-col gap-0.5">
            <h3 className="text-text-primary-dark text-sm font-bold">
              {t("attach.title", { count: attachments.length })}
            </h3>
            <p className="text-text-muted text-xs">{t("attach.order")}</p>
          </div>
          <ul className="m-0 flex list-none flex-col p-0">
            {attachments.map((a, index) => {
              const url = opened[index];
              const what =
                a.state === "reserved"
                  ? a.lapsed
                    ? null
                    : t("attach.measuring")
                  : a.state === "rejected"
                    ? t("attach.rejected")
                    : a.mime === "application/pdf"
                      ? pagesOf(a.pages)
                      : t("attach.photo");
              const repeats = a.repeats
                ? a.repeats.what === "document"
                  ? t("attach.repeats.document", { kind: word(`kind.${a.repeats.kind}`) ?? a.repeats.kind })
                  : a.repeats.what === "attachment"
                    ? t("attach.repeats.attachment", { label: a.repeats.label })
                    : t(`attach.repeats.${a.repeats.what}`)
                : null;
              const warn = a.lapsed ? t("attach.lapsed") : repeats;
              return (
                <li key={a.id} className="border-grey-100 flex items-start gap-3 border-t py-2.5 first:border-t-0">
                  <FileTextIcon size={20} aria-hidden className="text-text-muted shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      {url ? (
                        <a href={url} target="_blank" rel="noopener noreferrer" className="text-primary font-semibold">
                          {a.label}
                        </a>
                      ) : (
                        <span className="text-text-primary font-semibold">{a.label}</span>
                      )}
                      {what ? <span className="text-text-muted text-xs">{what}</span> : null}
                    </span>
                    {warn ? (
                      <span className="text-text-primary flex items-start gap-2 text-xs">
                        <span aria-hidden className="bg-warning mt-1 size-2 shrink-0 rounded-full" />
                        {warn}
                      </span>
                    ) : null}
                  </span>
                  {canAttach ? (
                    <ActsMenu
                      label={t("attach.menu", { name: a.label })}
                      icon={<DotsThreeVerticalIcon size={20} aria-hidden />}
                      acts={[
                        {
                          key: `tirar-${a.id}`,
                          label: t("attach.remove"),
                          title: t("attach.remove"),
                          line: t("attach.remove_hint"),
                          confirm: t("attach.remove_confirm"),
                          run: removeAttachmentAction.bind(null, caseId, a.id),
                        },
                      ]}
                      words={actsWords}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      {canAttach ? <AttachFiles caseId={caseId} lawsuit={lawsuit} words={attachWords()} /> : null}
    </section>
  );
}

/**
 * The petition's PDF as a file of its own: its pages, the file a lawyer sent it from, the way to put another file in its
 * place, and, when a proof attached to the lawsuit is that very file, the line that the petition may be the wrong one.
 */
function PetitionFile({
  caseId,
  piece,
  open,
  canWrite,
}: {
  caseId: string;
  piece: CasePiece;
  /** The link that opens the PDF; null when the store could not sign it now, the row then naming the file alone. */
  open: string | null;
  canWrite: boolean;
}) {
  const sameAsProof = (piece.attachments ?? []).find((a) => a.repeats?.what === "petition");
  const from = piece.sent_at && piece.source?.name ? t("piece.file_from", { name: piece.source.name }) : null;
  return (
    <div className="flex flex-col gap-2">
      <div className="border-grey-100 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3">
        <FilePdfIcon size={24} aria-hidden className="text-primary shrink-0" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {open ? (
            <a href={open} target="_blank" rel="noopener noreferrer" className="text-primary text-sm font-semibold">
              {t("piece.open_pdf")}
            </a>
          ) : (
            <span className="text-text-primary-dark text-sm font-semibold">{piece.file?.name}</span>
          )}
          <span className="text-text-muted text-xs">
            {[pagesOf(piece.file?.pages ?? piece.source?.pages), from].filter(Boolean).join(" · ")}
          </span>
        </span>
        {canWrite && piece.may_send ? (
          <SendPetition caseId={caseId} lawsuit={piece.lawsuit_id} again quiet replaces words={sendWords()} />
        ) : null}
      </div>
      {sameAsProof ? (
        <StateLine tone="attention" doing={t("piece.same_as_proof", { label: sameAsProof.label })} />
      ) : null}
    </div>
  );
}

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

async function Piece({
  caseId,
  piece,
  canWrite,
  several,
}: {
  caseId: string;
  piece: CasePiece;
  canWrite: boolean;
  /** The case has more than one piece: each says its state in a chip, the card's head the most urgent. */
  several: boolean;
}) {
  // A petition a lawyer sent ready is theirs: OneJur's versions, their reading and their facts are no longer it.
  const sent = piece.sent_at !== null;
  const current = sent ? null : piece.current;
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
  // With no PDF of the petition yet, the way to send one ready stays quiet at the foot; with one, beside it.
  const sendQuiet = canWrite && piece.may_send && !piece.file;
  // OneJur asked the client what the version left to complete, and waits for the answers to write it again.
  const waitingClient = piece.asked_client && piece.status === "review";
  const state = waitingClient
    ? t("piece.asked_client")
    : piece.status === "receiving"
      ? t("piece.state.receiving", { name: piece.sent_by ?? "" })
      : piece.status === "issued" && sent
        ? t("piece.state.sent", { name: piece.sent_by ?? "", day: day(piece.sent_at ?? piece.updated_at) })
        : piece.status === "writing"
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
  // What sets the piece aside or back is in its "⋯", each with its confirmation; the work of the day stays in sight.
  const acts: MenuAct[] = [];
  if (
    canWrite &&
    (piece.status === "review" || piece.status === "approved") &&
    piece.facts?.status !== "waived" &&
    piece.facts?.status !== "confirmed"
  ) {
    acts.push({
      key: `dispensar-${piece.id}`,
      label: t("piece.waive"),
      title: t("piece.waive"),
      line: t("piece.waive_hint"),
      confirm: t("piece.waive_confirm"),
      note: { label: t("piece.waive_reason"), minLength: 4, maxLength: 500 },
      run: waiveFactsAction.bind(null, caseId, piece.id),
    });
  }
  if (canWrite && piece.status === "approved" && !piece.file_id) {
    acts.push({
      key: `reabrir-${piece.id}`,
      label: t("piece.reopen"),
      title: t("piece.reopen"),
      line: t("piece.reopen_hint"),
      confirm: t("piece.reopen_confirm"),
      run: reopenPieceAction.bind(null, caseId, piece.id),
    });
  }
  if (canWrite && piece.status !== "issued" && piece.status !== "discarded" && piece.status !== "receiving") {
    acts.push({
      key: `desistir-${piece.id}`,
      label: t("piece.discard"),
      title: t("piece.discard"),
      line: t("piece.discard_hint"),
      confirm: t("piece.discard_confirm"),
      note: { label: t("piece.discard_reason"), minLength: 4, maxLength: 500 },
      run: discardPieceAction.bind(null, caseId, piece.id),
    });
  }
  const actsWords: ActsWords = {
    back: t("piece.cancel"),
    confirm: t("piece.discard_confirm"),
    save: t("piece.discard_confirm"),
    working: t("piece.working"),
    failed: t("error.failed"),
    errors: casesRefusals([
      "not_allowed",
      "not_in_visit",
      "piece_not_found",
      "piece_not_reopenable",
      "piece_not_discardable",
      "discard_reason",
      "waive_reason",
    ]),
  };
  return (
    <li className="border-grey-100 flex flex-col gap-3 border-t pt-4 first:border-t-0 first:pt-0">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary-dark text-base font-bold">{t("piece.kind.peticao")}</span>
        {several ? (
          waitingClient ? (
            <Chip tone="info">{t("piece.status.asked_client")}</Chip>
          ) : (
            <Chip tone={STATUS_TONE[piece.status]}>{t(`piece.status.${piece.status}`)}</Chip>
          )
        ) : null}
        {current ? <Chip>{t("piece.version", { version: current.number })}</Chip> : null}
        {acts.length > 0 ? (
          <span className="ml-auto">
            <ActsMenu
              label={t("piece.menu")}
              icon={<DotsThreeVerticalIcon size={20} aria-hidden />}
              acts={acts}
              words={actsWords}
            />
          </span>
        ) : null}
      </span>
      <StateLine tone={PIECE_STATE[waitingClient ? "asked_client" : piece.status]} doing={state} />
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
      {piece.file ? <PetitionFile caseId={caseId} piece={piece} open={open} canWrite={canWrite} /> : null}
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
              {/* Each source is registered from where it is missing, its form opened with the citation (the review of
                  2026-12-17, biblioteca-aprovacoes-links-9). */}
              {uncovered.map((source) => (
                <span key={source.key} className="text-text-primary flex flex-wrap items-baseline gap-x-3">
                  <span>
                    {source.label}
                    {source.gap ? ` · ${word(`piece.gap.${source.gap}`) ?? ""}` : ""}
                  </span>
                  {canWrite ? (
                    <Link
                      href={`/biblioteca?fonte=${encodeURIComponent(source.label)}`}
                      className="text-primary-dark text-sm font-semibold underline underline-offset-4"
                    >
                      {t("piece.register_source")}
                    </Link>
                  ) : null}
                </span>
              ))}
              {canWrite ? null : (
                <Link href="/biblioteca" className="text-primary-dark text-sm font-semibold">
                  {t("piece.go_sources")}
                </Link>
              )}
            </div>
          ) : null}
          {reading && reading.gaps.length > 0 ? (
            canWrite && waitingClient ? (
              <details className="text-sm">
                <summary className="text-primary cursor-pointer font-semibold">{t("piece.go_on_title")}</summary>
                <div className="mt-2 flex flex-col gap-3">
                  <p className="text-text-secondary-dark m-0">{t("piece.go_on_line")}</p>
                  <PieceFill
                    caseId={caseId}
                    piece={piece.id}
                    version={current.number}
                    body={current.body}
                    gaps={reading.gaps}
                    words={fillWords()}
                  />
                </div>
              </details>
            ) : canWrite ? (
              <PieceFill
                caseId={caseId}
                piece={piece.id}
                version={current.number}
                body={current.body}
                gaps={reading.gaps}
                words={fillWords()}
              />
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
      {piece.facts && !sent ? (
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
      {current && piece.status !== "writing" ? (
        <details className="text-sm">
          <summary className="text-text-primary cursor-pointer font-semibold">{t("piece.read_text")}</summary>
          <div className="border-grey-100 text-text-primary mt-2 rounded-lg border p-4 whitespace-pre-wrap">
            {current.body}
          </div>
        </details>
      ) : null}
      {canWrite &&
      current &&
      !waitingClient &&
      (piece.status === "review" || piece.status === "approved") &&
      !piece.file_id ? (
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
        <div className="flex flex-wrap items-start gap-3">
          {/* A file that did not serve is sent again first; asking OneJur to write it is then the other way. */}
          {sent ? null : <PieceStart caseId={caseId} lawsuit={null} piece={piece.id} words={words()} />}
          {piece.may_send ? (
            <SendPetition
              caseId={caseId}
              lawsuit={piece.lawsuit_id}
              again={sent}
              quiet={false}
              replaces={false}
              words={sendWords()}
            />
          ) : null}
          {sent ? <PieceStart caseId={caseId} lawsuit={null} piece={piece.id} words={words()} /> : null}
        </div>
      ) : sendQuiet ? (
        <SendPetition caseId={caseId} lawsuit={piece.lawsuit_id} again={sent} quiet replaces words={sendWords()} />
      ) : null}
      <Attachments
        caseId={caseId}
        lawsuit={piece.lawsuit_id}
        attachments={piece.attachments ?? []}
        canAttach={canWrite && piece.may_send}
      />
    </li>
  );
}

export async function PiecesCard({ caseId, claims }: { caseId: string; claims: Claims }) {
  const read = await readCasePieces(claims, caseId).catch(() => undefined);
  if (read === undefined) return <CardFailed title={t("piece.card_title")} what={t("piece.card_what")} />;
  if (read === null || (read.pieces.length === 0 && read.unstarted.length === 0)) return null;
  const several = read.pieces.length + read.unstarted.length > 1;
  // The card's head: the one piece's state, or the most urgent of several; a lawsuit with no piece yet waits.
  const states = [
    ...read.pieces.map((piece) => {
      const key = piece.asked_client && piece.status === "review" ? "asked_client" : piece.status;
      return { tone: PIECE_STATE[key], label: t(key === "issued" ? "piece.head.issued" : `piece.status.${key}`) };
    }),
    ...read.unstarted.map(() => ({ tone: "waiting" as StateTone, label: t("piece.head.unstarted") })),
  ].sort((a, b) => URGENCY.indexOf(a.tone) - URGENCY.indexOf(b.tone));
  return (
    <Card id="pecas">
      <CardTitle icon={<NotePencilIcon size={22} aria-hidden />} hint={t("piece.card_hint")} state={states[0]}>
        {t("piece.card_title")}
      </CardTitle>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {read.pieces.map((piece) => (
          <Piece key={piece.id} caseId={caseId} piece={piece} canWrite={read.can_write} several={several} />
        ))}
        {read.unstarted.map((lawsuit) => (
          <li
            key={lawsuit.lawsuit_id}
            className="border-grey-100 flex flex-col gap-3 border-t pt-4 first:border-t-0 first:pt-0"
          >
            <span className="text-text-primary-dark text-base font-bold">{t("piece.kind.peticao")}</span>
            <StateLine
              tone="waiting"
              doing={
                !lawsuit.confirmed
                  ? t("piece.waits_plan")
                  : !lawsuit.opponent
                    ? t("piece.waits_opponent")
                    : t("piece.waits_account")
              }
            />
            {read.can_write && lawsuit.confirmed && lawsuit.opponent ? (
              <div className="flex flex-wrap items-start gap-3">
                <PieceStart caseId={caseId} lawsuit={lawsuit.lawsuit_id} piece={null} words={words()} />
                {lawsuit.may_send ? (
                  <SendPetition
                    caseId={caseId}
                    lawsuit={lawsuit.lawsuit_id}
                    again={false}
                    quiet={false}
                    replaces={false}
                    words={sendWords()}
                  />
                ) : null}
              </div>
            ) : null}
            <Attachments
              caseId={caseId}
              lawsuit={lawsuit.lawsuit_id}
              attachments={lawsuit.attachments ?? []}
              canAttach={read.can_write && lawsuit.confirmed && lawsuit.may_send}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}
