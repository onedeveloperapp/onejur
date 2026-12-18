"use server";

// The acts on a case (parity CA-063, CA-064, CA-040): the client's link made, sent and ended, a document of the client
// sent by the firm, and a document decided, through the cases' commands, which the database checks again. The token
// goes back to the person's screen this once and is never kept here.
import { revalidatePath } from "next/cache";
import {
  cancelPaper,
  cancelSignature,
  decideDocument,
  answerForClient,
  decideOrder,
  goOnWithoutAnswers,
  finishAccountAudio,
  finishCaseUpload,
  finishPieceSend,
  finishAttachment,
  removeAttachment,
  startAccountAudio,
  startAttachment,
  startCaseUpload,
  startPieceSend,
  writeAccount,
  endClientLink,
  makeClientLink,
  markLinkSent,
  refreshSignature,
  confirmLawsuitClass,
  decideLawsuitSystem,
  nameLawsuitSystem,
  saveLawsuit,
  approvePiece,
  discardPiece,
  reopenPiece,
  waivePieceFacts,
  assumePieceSources,
  requestPiece,
  revisePiece,
  savePiece,
  retryPaper,
  sendForSignature,
} from "../../../../../domains/casos/index.ts";
import { decideMeeting, stopNotices } from "../../../../../domains/atendimento/index.ts";

export type LinkOutcome<T> = { ok: true; data: T } | { ok: false; code: string };

export async function makeClientLinkAction(caseId: string): Promise<LinkOutcome<{ token: string; expiresAt: string }>> {
  const made = await makeClientLink({ case: caseId });
  if (!made.ok) return { ok: false, code: made.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: { token: made.data.token, expiresAt: made.data.expiresAt } };
}

export async function markLinkSentAction(caseId: string, how: "copied" | "whatsapp"): Promise<LinkOutcome<null>> {
  const sent = await markLinkSent({ case: caseId, how });
  if (!sent.ok) return { ok: false, code: sent.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

export async function endClientLinkAction(caseId: string): Promise<LinkOutcome<null>> {
  const ended = await endClientLink({ case: caseId });
  if (!ended.ok) return { ok: false, code: ended.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

/** A person accepts or refuses a document of the case (parity CA-040); refusing says why to the client. */
export async function decideDocumentAction(
  caseId: string,
  document: string,
  accept: boolean,
  reason: string,
): Promise<LinkOutcome<{ state: "accepted" | "refused" }>> {
  const decided = await decideDocument({ document, accept, reason });
  if (!decided.ok) return { ok: false, code: decided.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: decided.data };
}

/** A person asks a paper issued again, after giving what it lacked or after a failure (parity CA-047). */
export async function retryPaperAction(caseId: string, paper: string): Promise<LinkOutcome<null>> {
  const done = await retryPaper({ paper });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

/** A person cancels a paper of the case with the reason; it stays cancelled (parity CA-047). */
export async function cancelPaperAction(caseId: string, paper: string, reason: string): Promise<LinkOutcome<null>> {
  const done = await cancelPaper({ paper, reason });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

/** A person sends an issued paper to be signed at the firm's account (parity CA-049). */
export async function sendForSignatureAction(caseId: string, paper: string): Promise<LinkOutcome<null>> {
  const done = await sendForSignature({ paper });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

/** A person asks OneJur to read a request to sign again at its provider now (parity CA-050). */
export async function refreshSignatureAction(caseId: string, envelope: string): Promise<LinkOutcome<null>> {
  const done = await refreshSignature({ envelope });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

/** A person cancels a request to sign with the reason; the provider is told (parity CA-049). */
export async function cancelSignatureAction(
  caseId: string,
  envelope: string,
  reason: string,
): Promise<LinkOutcome<null>> {
  const done = await cancelSignature({ envelope, reason });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

export async function writeAccountAction(caseId: string, text: string): Promise<LinkOutcome<null>> {
  const done = await writeAccount({ case: caseId, text });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

export async function startAccountAudioAction(
  caseId: string,
  input: { name: string; mime: string; bytes: number },
): Promise<LinkOutcome<{ fileId: string; uploadUrl: string }>> {
  const done = await startAccountAudio({ case: caseId, ...input });
  return done.ok ? { ok: true, data: done.data } : { ok: false, code: done.code };
}

export async function finishAccountAudioAction(caseId: string, file: string): Promise<LinkOutcome<null>> {
  const done = await finishAccountAudio({ file });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

export async function startCaseUploadAction(
  caseId: string,
  input: { need: string; name: string; mime: string; bytes: number },
): Promise<LinkOutcome<{ fileId: string; uploadUrl: string }>> {
  const done = await startCaseUpload(input);
  return done.ok ? { ok: true, data: done.data } : { ok: false, code: done.code };
}

export async function finishCaseUploadAction(caseId: string, file: string): Promise<LinkOutcome<null>> {
  const done = await finishCaseUpload({ file });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

export async function startPieceSendAction(
  caseId: string,
  input: { lawsuit: string; name: string; mime: string; bytes: number },
): Promise<LinkOutcome<{ fileId: string; uploadUrl: string }>> {
  const done = await startPieceSend(input);
  return done.ok ? { ok: true, data: done.data } : { ok: false, code: done.code };
}

export async function finishPieceSendAction(caseId: string, lawsuit: string, file: string): Promise<LinkOutcome<null>> {
  const done = await finishPieceSend({ lawsuit, file });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

export async function startAttachmentAction(
  caseId: string,
  input: { lawsuit: string; name: string; mime: string; bytes: number },
): Promise<LinkOutcome<{ fileId: string; uploadUrl: string }>> {
  const done = await startAttachment(input);
  return done.ok ? { ok: true, data: done.data } : { ok: false, code: done.code };
}

export async function finishAttachmentAction(
  caseId: string,
  lawsuit: string,
  file: string,
): Promise<LinkOutcome<null>> {
  const done = await finishAttachment({ lawsuit, file });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

export async function removeAttachmentAction(caseId: string, attachment: string): Promise<{ code: string | null }> {
  const done = await removeAttachment({ attachment });
  if (!done.ok) return { code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { code: null };
}

export async function decideOrderAction(
  caseId: string,
  verdict: "approved" | "returned" | "rejected",
  note: string,
): Promise<LinkOutcome<null>> {
  const done = await decideOrder({ case: caseId, verdict, note });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

export async function answerForClientAction(
  caseId: string,
  question: string,
  text: string,
): Promise<LinkOutcome<null>> {
  const done = await answerForClient({ case: caseId, question, text });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

export async function goOnWithoutAnswersAction(caseId: string): Promise<LinkOutcome<null>> {
  const done = await goOnWithoutAnswers({ case: caseId });
  if (!done.ok) return { ok: false, code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { ok: true, data: null };
}

/** A person of the firm stops a client's process notices because they asked, or takes them back (parity AT-058). */
export async function stopNoticesAction(
  caseId: string,
  person: string,
  stop: boolean,
): Promise<{ code: string | null }> {
  const done = await stopNotices({ case: caseId, person, stop });
  if (!done.ok) return { code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { code: null };
}

/** How the case goes on after a meeting held with the client (parity AT-032). */
export async function decideMeetingAction(
  caseId: string,
  meeting: string,
  outcome: "seguir" | "remarcar" | "faltou",
): Promise<{ code: string | null }> {
  const done = await decideMeeting({ meeting, outcome });
  if (!done.ok) return { code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { code: null };
}

/** The opposing parties as the form lists them, each row a name and its CPF or CNPJ, in order. */
function opponentsOf(form: FormData): { name: string; doc: string }[] {
  const names = form.getAll("opponent_name").map(String);
  const docs = form.getAll("opponent_doc").map(String);
  return names.map((name, index) => ({ name, doc: docs[index] ?? "" }));
}

/** A planned lawsuit edited and confirmed by a person (TB-016), from the form's fields. */
export async function saveLawsuitAction(
  caseId: string,
  lawsuitId: string,
  _previous: { code: string | null; saved: boolean },
  form: FormData,
): Promise<{ code: string | null; saved: boolean }> {
  const text = (name: string) => String(form.get(name) ?? "");
  const cents = (value: string): number | null => {
    const digits = value.replace(/[^\d,]/gu, "");
    if (!digits) return null;
    const [whole, part = ""] = digits.split(",");
    const value100 = Number(`${whole || "0"}.${(part + "00").slice(0, 2)}`);
    return Number.isFinite(value100) && value100 > 0 ? Math.round(value100 * 100) : null;
  };
  const claimants = form
    .getAll("claimant")
    .map(String)
    .map((partyId) => ({
      partyId,
      claimCents: cents(text(`claim_${partyId}`)),
      freeJustice: form.get(`free_${partyId}`) === "on",
    }));
  const done = await saveLawsuit({
    id: lawsuitId,
    court: text("court") || null,
    comarca: text("comarca"),
    unit: text("unit"),
    kind: (text("kind") || null) as "juizado" | "comum" | null,
    forumBasis: (text("forum_basis") || "domicile") as "domicile",
    forumCity: text("forum_city"),
    forumUf: text("forum_uf").toUpperCase(),
    forumReason: text("forum_reason"),
    opponents: opponentsOf(form),
    subject: text("subject"),
    claimants,
    lawyers: form.getAll("lawyer").map(String),
  });
  if (!done.ok) return { code: done.code, saved: false };
  revalidatePath(`/casos/${caseId}`);
  return { code: null, saved: true };
}

/** The acts on a piece (IA-032 to IA-038): asked, a new version asked, a version written, approved. */
export async function requestPieceAction(caseId: string, lawsuit: string): Promise<{ code: string | null }> {
  const done = await requestPiece({ lawsuit });
  if (!done.ok) return { code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { code: null };
}

export async function revisePieceAction(caseId: string, piece: string, note: string): Promise<{ code: string | null }> {
  const done = await revisePiece({ piece, note });
  if (!done.ok) return { code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { code: null };
}

export async function savePieceAction(
  caseId: string,
  piece: string,
  body: string,
  base: number,
): Promise<{ code: string | null; blockers: string[] }> {
  const done = await savePiece({ piece, body, base });
  if (!done.ok) return { code: done.code, blockers: [] };
  revalidatePath(`/casos/${caseId}`);
  return { code: null, blockers: done.data.blockers };
}

export async function approvePieceAction(
  caseId: string,
  piece: string,
  version: number,
  hash: string,
): Promise<{ code: string | null }> {
  const done = await approvePiece({ piece, version, hash });
  if (!done.ok) return { code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { code: null };
}

export async function assumeSourcesAction(
  caseId: string,
  piece: string,
  version: number,
  hash: string,
  keys: string[],
): Promise<{ code: string | null }> {
  const done = await assumePieceSources({ piece, version, hash, keys });
  if (!done.ok) return { code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { code: null };
}

export async function waiveFactsAction(
  caseId: string,
  piece: string,
  _value?: string,
  reason?: string,
): Promise<{ code: string | null }> {
  const done = await waivePieceFacts({ piece, reason: reason ?? "" });
  if (!done.ok) return { code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { code: null };
}

export async function discardPieceAction(
  caseId: string,
  piece: string,
  _value?: string,
  reason?: string,
): Promise<{ code: string | null }> {
  const done = await discardPiece({ piece, reason: reason ?? "" });
  if (!done.ok) return { code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { code: null };
}

export async function reopenPieceAction(caseId: string, piece: string): Promise<{ code: string | null }> {
  const done = await reopenPiece({ piece });
  if (!done.ok) return { code: done.code };
  revalidatePath(`/casos/${caseId}`);
  return { code: null };
}

export async function decideSystemAction(
  caseId: string,
  id: string,
  approve: boolean,
  reason: string,
): Promise<{ code: string | null }> {
  const r = await decideLawsuitSystem({ id, approve, reason });
  if (r.ok) revalidatePath(`/casos/${caseId}`);
  return { code: r.ok ? null : r.code };
}

export async function nameSystemAction(
  caseId: string,
  id: string,
  system: "projudi" | "eproc" | "pje" | "esaj" | "outro",
  reason: string,
): Promise<{ code: string | null }> {
  const r = await nameLawsuitSystem({ id, system, reason });
  if (r.ok) revalidatePath(`/casos/${caseId}`);
  return { code: r.ok ? null : r.code };
}

export async function confirmClassAction(
  caseId: string,
  id: string,
  className: string,
  subject: string,
): Promise<{ code: string | null }> {
  const r = await confirmLawsuitClass({ id, className, subject });
  if (r.ok) revalidatePath(`/casos/${caseId}`);
  return { code: r.ok ? null : r.code };
}
