"use client";

// The firm's letterhead (parity ID-033, IA-062), in Dados do escritório and in the setup's step "O escritório". The
// person sends the Word document or the PDF the firm already writes on; OneJur copies the paper (never draws it again,
// the owner of ONE, 2026-11-25) and, once the copy is ready, shows a page of example written inside the measure it took,
// with what it found (the text of a document left out, the fonts its server wrote in another) and that it may err. The
// paper is used only after a person confirms it: on the settings page by its own button, in the setup by the step's
// primary, chosen in the step by a switch. The page of example shows small beside where the paper stands (the owner,
// 2026-12-17), a link to it whole; to check it, at full size where the screen is wide. A Word letterhead's header
// picture becomes the firm's logo when the firm has none. Who does not manage the firm account reads where the paper
// stands and changes nothing.
import { FileTextIcon } from "@phosphor-icons/react/ssr";
import { putSigned } from "@onejur/storage/put";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, buttonClass } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { Dialog } from "../../../../../ui/dialog.tsx";
import { PdfThumb } from "../../../../../ui/pdf-thumb.tsx";
import { StateLine } from "../../../../../ui/state-line.tsx";
import { Switch } from "../../../../../ui/switch.tsx";
import { finishLogoAction, setLogoAction, startLogoAction } from "./brand-actions.ts";
import {
  confirmLetterheadAction,
  finishLetterheadAction,
  removeLetterheadAction,
  setLetterheadAction,
  startLetterheadAction,
} from "./letterhead-actions.ts";
import { prepareLogo } from "./logo-prepare.ts";

const PDF = "application/pdf";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
/** The purpose letterhead's own limit; the database checks it again. */
const MOST_BYTES = 10 * 1024 * 1024;
const SAMPLE = "/api/timbrado/exemplo";

export interface LetterheadWords {
  title: string;
  lead: string;
  none: string;
  send: string;
  replace: string;
  types: string;
  sending: string;
  confirming: string;
  sent: string;
  copyingWord: string;
  copyingPdf: string;
  copyingDetail: string;
  check: string;
  sampleTitle: string;
  sampleOpen: string;
  samplePdf: string;
  sampleWord: string;
  pdfHow: string;
  stripped: string;
  /** With {fonts}. */
  fonts: string;
  use: string;
  confirmed: string;
  inUse: string;
  waitsManager: string;
  failed: string;
  problems: Record<string, string>;
  remove: string;
  removeTitle: string;
  removeLine: string;
  removed: string;
  back: string;
  logoTaken: string;
  onlyManagers: string;
  failedAct: string;
  errors: Record<string, string>;
}

export interface LetterheadData {
  state: "converting" | "ready" | "failed" | null;
  problem: string | null;
  /** The file the firm sent is a Word document (else a PDF). */
  word: boolean;
  /** The copy of the paper, while it is ready: its file names the page of example's address. */
  paperFileId: string | null;
  stripped: boolean;
  missing: string[];
  confirmed: boolean;
  canEdit: boolean;
  /** The firm has a logo: a Word letterhead's header picture is not taken as one. */
  hasLogo: boolean;
}

/** The type of a picked file, by what the browser says or, where it says nothing, by its name. */
function typeOf(file: File): string | null {
  if (file.type === PDF || file.type === DOCX) return file.type;
  if (file.type) return null;
  if (/\.pdf$/iu.test(file.name)) return PDF;
  if (/\.docx$/iu.test(file.name)) return DOCX;
  return null;
}

type Busy = "sending" | "confirming" | "removing" | null;

export function LetterheadCard({
  data,
  words,
  framed = true,
  decide,
}: {
  data: LetterheadData;
  words: LetterheadWords;
  /** In a page, a card of its own; inside a step, a group of the step's card. */
  framed?: boolean;
  /** In the setup: whether the step's primary confirms the paper, chosen by the switch. */
  decide?: { on: boolean; set: (on: boolean) => void };
}) {
  const router = useRouter();
  const fileId = useId();
  const [busy, setBusy] = useState<Busy>(null);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [removing, setRemoving] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const fail = (code: string) => {
    if (!alive.current) return;
    setBusy(null);
    setSaid({ text: words.errors[code] ?? words.failedAct, error: true });
  };

  /** The header picture of a Word letterhead, given as the firm's logo; nothing is said when it cannot be. */
  async function logoFromHeader(file: File): Promise<boolean> {
    try {
      const { docxHeaderPicture } = await import("@onejur/documents/letterhead-docx");
      const picture = docxHeaderPicture(new Uint8Array(await file.arrayBuffer()));
      if (!picture) return false;
      const prepared = await prepareLogo(new Blob([picture.bytes as BlobPart], { type: picture.mime }));
      const started = await startLogoAction(prepared.png.size);
      if (!started.ok) return false;
      const put = await putSigned(started.data.uploadUrl, prepared.png, "image/png");
      if (!put.ok) return false;
      const finished = await finishLogoAction(started.data.fileId);
      if (!finished.ok) return false;
      return (await setLogoAction(started.data.fileId, prepared.color)).ok;
    } catch {
      return false;
    }
  }

  async function send(file: File) {
    const mime = typeOf(file);
    if (!mime) return fail("type_not_allowed");
    if (file.size === 0) return fail("empty");
    if (file.size > MOST_BYTES) return fail("too_large");
    setSaid(null);
    setBusy("sending");
    const started = await startLetterheadAction(file.name, mime, file.size);
    if (!started.ok) return fail(started.code);
    const put = await putSigned(started.data.uploadUrl, file, mime);
    if (!put.ok) return fail("upload_failed");
    const finished = await finishLetterheadAction(started.data.fileId);
    if (!finished.ok) return fail(finished.code);
    const set = await setLetterheadAction(started.data.fileId);
    if (!set.ok) return fail(set.code);
    const logo = mime === DOCX && !data.hasLogo ? await logoFromHeader(file) : false;
    if (!alive.current) return;
    setBusy(null);
    setSaid({ text: logo ? `${words.sent} ${words.logoTaken}` : words.sent, error: false });
    decide?.set(true);
    router.refresh();
  }

  async function confirm() {
    setSaid(null);
    setBusy("confirming");
    const done = await confirmLetterheadAction();
    if (!done.ok) return fail(done.code);
    if (!alive.current) return;
    setBusy(null);
    setSaid({ text: words.confirmed, error: false });
    router.refresh();
  }

  async function remove() {
    setSaid(null);
    setBusy("removing");
    const done = await removeLetterheadAction();
    if (!alive.current) return;
    setRemoving(false);
    if (!done.ok) return fail(done.code);
    setBusy(null);
    setSaid({ text: words.removed, error: false });
    router.refresh();
  }

  const ready = data.state === "ready" && data.paperFileId !== null;
  const toCheck = ready && !data.confirmed;
  const sample = ready ? `${SAMPLE}?papel=${data.paperFileId}` : null;
  const notes = toCheck
    ? [
        data.word ? words.sampleWord : words.samplePdf,
        data.stripped ? words.stripped : null,
        data.missing.length > 0 ? words.fonts.replace("{fonts}", data.missing.join(", ")) : null,
      ].filter((note): note is string => note !== null)
    : [];
  const status = busy === "sending" ? words.sending : (said?.text ?? null);
  const open = sample ? (
    <a href={sample} target="_blank" rel="noreferrer" className={buttonClass("text", "sm", "self-start")}>
      {words.sampleOpen}
    </a>
  ) : null;

  const body = (
    <>
      {framed ? null : <p className="text-text-secondary-dark text-sm">{words.lead}</p>}
      {data.state === null ? <p className="text-text-muted text-sm">{words.none}</p> : null}
      {data.state === "converting" ? (
        <StateLine doing={data.word ? words.copyingWord : words.copyingPdf} progress={words.copyingDetail} />
      ) : null}
      {data.state === "failed" ? (
        <div className="flex flex-col gap-1">
          <p className="text-text-primary flex items-center gap-1.5 text-sm font-semibold">
            <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
            {words.failed}
          </p>
          <p className="text-text-primary text-sm">{words.problems[data.problem ?? ""] ?? words.failedAct}</p>
          {data.word ? <p className="text-text-muted text-sm">{words.pdfHow}</p> : null}
        </div>
      ) : null}
      {toCheck && !data.canEdit && sample ? (
        <div className="flex items-start gap-4">
          <PdfThumb src={sample} label={words.sampleOpen} />
          <div className="flex min-w-0 flex-col gap-2">
            <p className="text-text-primary text-sm">{words.waitsManager}</p>
            {open}
          </div>
        </div>
      ) : null}
      {toCheck && data.canEdit ? (
        <div className="flex flex-col gap-3">
          <p className="text-text-primary text-sm font-semibold">{words.check}</p>
          {notes.map((note) => (
            <p key={note} className="text-text-secondary-dark max-w-2xl text-sm">
              {note}
            </p>
          ))}
          {data.word ? <p className="text-text-muted max-w-2xl text-sm">{words.pdfHow}</p> : null}
          {/* A phone's browser does not draw a PDF in a frame: there, the page drawn small opens it. */}
          {sample ? <PdfThumb src={sample} label={words.sampleOpen} className="md:hidden" /> : null}
          <iframe
            key={sample}
            src={sample ?? undefined}
            title={words.sampleTitle}
            className="border-grey-100 bg-grey-25 hidden h-[34rem] w-full max-w-2xl rounded-lg border md:block"
          />
          {open}
          {decide ? (
            <Switch
              label={words.use}
              hint={words.inUse}
              checked={decide.on}
              disabled={busy !== null}
              onChange={(event) => decide.set(event.target.checked)}
            />
          ) : (
            <Button
              className="self-start"
              disabled={busy !== null}
              onClick={() => void confirm().catch(() => fail("failed"))}
            >
              {busy === "confirming" ? words.confirming : words.use}
            </Button>
          )}
        </div>
      ) : null}
      {ready && data.confirmed && sample ? (
        <div className="flex items-start gap-4">
          <PdfThumb src={sample} label={words.sampleOpen} />
          <div className="flex min-w-0 flex-col gap-2">
            <p className="text-text-primary flex items-center gap-1.5 text-sm">
              <span aria-hidden className="bg-success size-2 shrink-0 rounded-full" />
              {words.inUse}
            </p>
            {open}
          </div>
        </div>
      ) : null}
      {data.canEdit ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor={fileId}
              aria-disabled={busy !== null}
              className={buttonClass("outline", "md", busy ? "pointer-events-none opacity-60" : "cursor-pointer")}
            >
              {data.state === null ? words.send : words.replace}
            </label>
            <input
              id={fileId}
              type="file"
              accept={`${PDF},${DOCX},.pdf,.docx`}
              className="sr-only"
              disabled={busy !== null}
              onChange={(event) => {
                const picked = event.target.files?.[0];
                event.target.value = "";
                if (picked) void send(picked).catch(() => fail("failed"));
              }}
            />
            {data.state !== null ? (
              <Button variant="text" disabled={busy !== null} onClick={() => setRemoving(true)}>
                {words.remove}
              </Button>
            ) : null}
            <p
              role="status"
              className={
                said?.error && !busy
                  ? "text-text-primary flex items-center gap-1.5 text-sm"
                  : "text-text-secondary-dark text-sm"
              }
            >
              {said?.error && !busy ? <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" /> : null}
              {status}
            </p>
          </div>
          <p className="text-text-muted text-sm">{words.types}</p>
        </div>
      ) : (
        <p className="text-text-muted text-sm">{words.onlyManagers}</p>
      )}
      <Dialog
        open={removing}
        onClose={() => setRemoving(false)}
        title={words.removeTitle}
        footer={
          <>
            <Button variant="outline" disabled={busy !== null} onClick={() => setRemoving(false)}>
              {words.back}
            </Button>
            <Button disabled={busy !== null} onClick={() => void remove().catch(() => fail("failed"))}>
              {words.remove}
            </Button>
          </>
        }
      >
        <p className="text-text-secondary-dark text-sm">{words.removeLine}</p>
      </Dialog>
    </>
  );

  return framed ? (
    <Card>
      <CardTitle icon={<FileTextIcon size={22} aria-hidden />} hint={words.lead}>
        {words.title}
      </CardTitle>
      {body}
    </Card>
  ) : (
    <Group title={words.title}>{body}</Group>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="text-text-primary mb-2 text-base font-bold">{title}</legend>
      {children}
    </fieldset>
  );
}
