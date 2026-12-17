"use client";

// An article of the firm's site in a side panel (parity MK-059): the very text its author approves, with the question
// it answers, its sources, what the OAB's rule found in it and that OneJur may err. Its author approves it by its
// fingerprint, or sends it back to OneJur with what should change; the approval opens only when the rule finds
// nothing, and ends in a dialog that says what follows. Anybody else of the firm reads it.
import { SealCheckIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Dialog } from "../../../ui/dialog.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { Notice } from "../../../ui/notice.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { findingLines, sourceDate, type SiteArticleRead } from "./site.ts";
import { refusalWords } from "./site-forms.tsx";

type Settled = { code: string | null };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-grey-100 flex flex-col gap-2 border-t pt-4">
      <h3 className="text-text-primary m-0 text-base font-bold">{title}</h3>
      {children}
    </section>
  );
}

export function SiteArticlePanel({
  article,
  mine,
  authorName,
  approvedOn,
  closeHref,
  decide,
  limits,
  words,
}: {
  article: SiteArticleRead;
  /** Whether this person signs it, and so approves it. */
  mine: boolean;
  authorName: string;
  /** The day it was approved, said by the server. */
  approvedOn: string | null;
  closeHref: string;
  decide: (approve: boolean, hash: string, note: string | null) => Promise<Settled>;
  limits: { min: number; max: number };
  words: Record<string, string>;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  const [changing, setChanging] = useState(false);
  const [note, setNote] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);
  const [pending, start] = useTransition();
  const close = () => router.push(closeHref, { scroll: false });
  const waiting = article.state === "waiting";
  const decides = waiting && mine && article.hash !== null;
  const lines = findingLines(article.findings);

  const send = (approve: boolean) =>
    start(async () => {
      setSaid(null);
      const result = await decide(approve, article.hash ?? "", approve ? null : note.trim()).catch(() => ({
        code: "failed",
      }));
      if (result.code) {
        setSaid(refusalWords(words, "sitea.", result.code));
        if (result.code === "article_changed" || result.code === "not_waiting") router.refresh();
        return;
      }
      if (approve) {
        setApproved(true);
        return;
      }
      setChanging(false);
      setNote("");
      router.refresh();
    });

  return (
    <>
      <Drawer
        title={decides ? w("sitea.title") : w("sitea.title_read")}
        closeLabel={w("sitea.close")}
        closeIcon={<XIcon size={20} aria-hidden />}
        onClose={close}
        wide
        footer={
          decides ? (
            changing ? (
              <form
                className="flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  send(false);
                }}
              >
                <TextAreaField
                  name="artigo-mudanca"
                  label={w("sitea.note_label")}
                  hint={w("sitea.note_hint")}
                  rows={3}
                  minLength={limits.min}
                  maxLength={limits.max}
                  required
                  value={note}
                  error={said}
                  onChange={(event) => setNote(event.target.value)}
                />
                <span className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={pending || note.trim().length < limits.min}>
                    {pending ? w("sitea.sending") : w("sitea.send")}
                  </Button>
                  <Button variant="text" disabled={pending} onClick={() => setChanging(false)}>
                    {w("sitea.cancel")}
                  </Button>
                </span>
              </form>
            ) : (
              <div className="flex flex-col gap-2">
                {said ? <Notice tone="error">{said}</Notice> : null}
                <span className="flex flex-wrap gap-2">
                  <Button disabled={pending || lines.length > 0} onClick={() => send(true)}>
                    {pending ? w("sitea.approving") : w("sitea.approve")}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={pending}
                    onClick={() => {
                      setSaid(null);
                      setChanging(true);
                    }}
                  >
                    {w("sitea.change")}
                  </Button>
                </span>
              </div>
            )
          ) : undefined
        }
      >
        {article.state === "writing" ? <Notice tone="info">{w("sitea.writing")}</Notice> : null}
        {article.state === "failed" ? <Notice tone="warning">{w("sitea.failed")}</Notice> : null}
        {waiting && !mine ? <Notice tone="info">{w("sitea.not_yours", { name: authorName })}</Notice> : null}
        {decides ? <p className="text-text-secondary-dark m-0 text-sm">{w("sitea.line")}</p> : null}
        {article.state === "approved" && approvedOn ? (
          <Notice tone="success">{w("sitea.approved", { when: approvedOn })}</Notice>
        ) : null}
        {article.return_note && article.state !== "approved" ? (
          <p className="text-text-muted m-0 text-xs">{w("sitea.returned", { note: article.return_note })}</p>
        ) : null}

        <div className="flex flex-col gap-1">
          <span className="text-text-muted text-xs">{w("sitea.question")}</span>
          <p className="text-text-primary m-0 text-sm">{article.question}</p>
        </div>

        {lines.length > 0 ? (
          <Section title={w("sitea.findings_title")}>
            {decides ? <p className="text-text-secondary-dark m-0 text-sm">{w("sitea.findings_hold")}</p> : null}
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {lines.map((line) => (
                <li key={line.key} className="flex flex-col gap-0.5">
                  <span className="flex items-start gap-2 text-sm">
                    <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
                    <span className="text-text-primary">
                      {w(`check.${line.key}`)} <span className="text-text-muted text-xs">{line.article}</span>
                    </span>
                  </span>
                  {line.found.map((found) => (
                    <span key={`${found.where}-${found.excerpt}`} className="text-text-primary pl-4 text-sm">
                      {w("sitea.found", { excerpt: found.excerpt })}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {article.title && article.answer ? (
          <article className="border-grey-100 flex flex-col gap-3 border-t pt-4">
            <h3 className="text-text-primary m-0 text-lg font-bold">{article.title}</h3>
            <p className="text-text-muted m-0 text-xs">{w("sitea.by", { name: authorName })}</p>
            <p className="text-text-primary m-0 text-sm whitespace-pre-line">{article.answer}</p>
            {article.sections.map((section) => (
              <div key={section.question} className="flex flex-col gap-1">
                <h4 className="text-text-primary m-0 text-sm font-bold">{section.question}</h4>
                <p className="text-text-primary m-0 text-sm whitespace-pre-line">{section.answer}</p>
              </div>
            ))}
            {article.sources.length > 0 ? (
              <div className="flex flex-col gap-1">
                <span className="text-text-muted text-xs">{w("sitea.sources")}</span>
                <ul className="text-text-secondary-dark m-0 flex list-disc flex-col gap-0.5 pl-5 text-sm">
                  {article.sources.map((source) => (
                    <li key={`${source.name}-${source.date}`}>
                      {source.date ? `${source.name} · ${sourceDate(source.date)}` : source.name}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="text-text-muted m-0 text-xs">{w("sitea.may_err")}</p>
          </article>
        ) : null}
      </Drawer>
      <Dialog
        open={approved}
        onClose={() => {
          setApproved(false);
          close();
          router.refresh();
        }}
        title={w("sitea.outcome_title")}
        footer={
          <Button
            onClick={() => {
              setApproved(false);
              close();
              router.refresh();
            }}
          >
            {w("sitea.outcome_close")}
          </Button>
        }
      >
        <span className="text-success flex justify-center">
          <SealCheckIcon size={48} aria-hidden />
        </span>
        <p className="text-text-primary m-0 text-sm">{w("sitea.outcome_line")}</p>
      </Dialog>
    </>
  );
}
