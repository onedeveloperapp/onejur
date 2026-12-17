"use client";

// One page of the firm's site in a side panel (parity MK-057, MK-062): where its words stand, what the OAB's rule found
// in it, its head as Google shows it (the person's words stay through every rewrite), each block with "Reescrever esta
// seção" and the whole page, its preview, and, for an area's page, taking it out of the site. Who does not publish the
// site reads it all. The page reads again after each act; the mark `site` brings OneJur's new words by itself.
import { ArrowSquareOutIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, buttonClass } from "../../../ui/button.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { InfoHint } from "../../../ui/info-hint.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { findingLines, type SiteBlock, type SitePageRead } from "./site.ts";
import { refusalWords } from "./site-forms.tsx";

type Settled = { code: string | null };

export interface SitePageActions {
  head: (title: string, description: string) => Promise<Settled>;
  hidden: (hidden: boolean) => Promise<Settled>;
  rewrite: (block: string | null, request: string) => Promise<Settled>;
}

/** The words of a block, in one short line for its place in the list. */
function blockText(block: SiteBlock): string {
  if (block.kind === "text") return block.paragraphs.join(" ");
  if (block.kind === "steps") return block.steps.map((step) => step.title).join(" · ");
  return block.items.map((item) => item.question).join(" · ");
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  /** What the section is, behind an "i" beside its title, with the "i"'s own words. */
  hint?: { text: string; open: string; close: string };
  children: React.ReactNode;
}) {
  return (
    <section className="border-grey-100 flex flex-col gap-2 border-t pt-4 first:border-t-0 first:pt-0">
      <span className="flex items-center gap-2">
        <h3 className="text-text-primary m-0 text-base font-bold">{title}</h3>
        {hint ? <InfoHint text={hint.text} openLabel={hint.open} closeLabel={hint.close} /> : null}
      </span>
      {children}
    </section>
  );
}

export function SitePagePanel({
  page,
  name,
  may,
  previewHref,
  closeHref,
  actions,
  limits,
  words,
}: {
  page: SitePageRead;
  /** What the page is, in the person's words (Início, an area's name). */
  name: string;
  /** Whether this person publishes the site, and so changes its pages. */
  may: boolean;
  previewHref: string;
  closeHref: string;
  actions: SitePageActions;
  limits: { title: number; description: number; request: { min: number; max: number } };
  words: Record<string, string>;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  const info = (key: string) => ({ text: w(key), open: w("sitep.info_open"), close: w("sitep.info_close") });
  const [title, setTitle] = useState(page.title);
  const [description, setDescription] = useState(page.description);
  // The panel is mounted again only when OneJur writes the page again: a key that changed on the person's own save
  // would drop the "saved" it confirms. A head OneJur changes while the panel is open is taken in here.
  const [head, setHead] = useState({ title: page.title, description: page.description });
  if (head.title !== page.title || head.description !== page.description) {
    setHead({ title: page.title, description: page.description });
    setTitle(page.title);
    setDescription(page.description);
  }
  const [asking, setAsking] = useState<string | null>(null);
  const [request, setRequest] = useState("");
  const [said, setSaid] = useState<{ where: string; text: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const close = () => router.push(closeHref, { scroll: false });
  const privacy = page.role === "privacidade";
  const blocks = page.content?.blocks ?? [];
  const whereOf = (where: string) => {
    const block = /^b(\d+)$/u.exec(where);
    if (block) return w("sitep.where_block", { n: block[1] ?? "" });
    return words[`sitep.where_${where}`] ?? where;
  };
  const sectionOf = (key: string | null) => {
    const index = blocks.findIndex((block) => block.key === key);
    return index >= 0 ? index + 1 : null;
  };
  const lines = findingLines(page.findings);

  const act = (where: string, run: () => Promise<Settled>, after?: () => void) =>
    start(async () => {
      setSaid(null);
      setSaved(false);
      const result = await run().catch(() => ({ code: "failed" }));
      if (result.code) {
        setSaid({ where, text: refusalWords(words, "sitep.", result.code) });
        return;
      }
      after?.();
      router.refresh();
    });

  const headChanged = title.trim() !== page.title || description.trim() !== page.description;
  const rewriting = page.rewrite_request
    ? page.rewrite_block
      ? w("sitep.rewriting_block", { n: sectionOf(page.rewrite_block) ?? "", request: page.rewrite_request })
      : w("sitep.rewriting_page", { request: page.rewrite_request })
    : null;

  const askForm = (key: string, block: string | null) =>
    asking === key ? (
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          act(
            key,
            () => actions.rewrite(block, request.trim()),
            () => {
              setAsking(null);
              setRequest("");
            },
          );
        }}
      >
        <TextAreaField
          name={`pedido-${key}`}
          label={w("sitep.request_label")}
          hint={w("sitep.request_hint")}
          rows={3}
          minLength={limits.request.min}
          maxLength={limits.request.max}
          required
          value={request}
          error={said?.where === key ? said.text : null}
          onChange={(event) => setRequest(event.target.value)}
        />
        <span className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={pending || request.trim().length < limits.request.min}
          >
            {pending ? w("sitep.sending") : w("sitep.send")}
          </Button>
          <Button variant="text" size="sm" disabled={pending} onClick={() => setAsking(null)}>
            {w("sitep.cancel")}
          </Button>
        </span>
      </form>
    ) : (
      <Button
        variant="text"
        size="sm"
        className="self-start"
        disabled={pending || Boolean(page.rewrite_request)}
        onClick={() => {
          setAsking(key);
          setRequest("");
          setSaid(null);
        }}
      >
        {block ? w("sitep.rewrite_block") : w("sitep.rewrite_page")}
      </Button>
    );

  return (
    <Drawer
      title={name}
      closeLabel={w("sitep.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
      onClose={close}
      wide
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <a href={previewHref} target="_blank" rel="noopener" className={buttonClass("outline", "md", "no-underline")}>
            <ArrowSquareOutIcon size={18} aria-hidden />
            {w("sitep.preview")}
          </a>
          {may && page.role === "area" ? (
            <Button
              variant="text"
              className="ml-auto"
              disabled={pending}
              onClick={() => act("hidden", () => actions.hidden(!page.hidden))}
            >
              {page.hidden ? w("sitep.show") : w("sitep.hide")}
            </Button>
          ) : null}
        </div>
      }
    >
      {said?.where === "hidden" ? <Notice tone="error">{said.text}</Notice> : null}
      {page.hidden ? <Notice tone="info">{w("sitep.hidden_line")}</Notice> : null}
      {privacy ? <p className="text-text-secondary-dark m-0 text-sm">{w("sitep.privacy")}</p> : null}
      {rewriting ? <Notice tone="info">{rewriting}</Notice> : null}
      {!privacy && !page.content && page.state !== "failed" && !rewriting ? (
        <Notice tone="info">{w("sitep.writing")}</Notice>
      ) : null}
      {!privacy && page.state === "failed" && !rewriting ? (
        <Notice tone="warning">
          <span className="flex flex-col items-start gap-2">
            {w("sitep.failed")}
            {may ? (
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => act("again", () => actions.rewrite(null, w("sitep.again_request")))}
              >
                {w("sitep.again")}
              </Button>
            ) : null}
            {said?.where === "again" ? <span>{said.text}</span> : null}
          </span>
        </Notice>
      ) : null}
      {!may ? <p className="text-text-secondary-dark m-0 text-sm">{w("sitep.read_only")}</p> : null}

      {lines.length > 0 ? (
        <Section title={w("sitep.findings_title")} hint={info("sitep.findings_hint")}>
          <p className="text-text-secondary-dark m-0 text-sm">{w("sitep.findings_line")}</p>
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
                    {w("sitep.found", { excerpt: found.excerpt, where: whereOf(found.where) })}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title={w("sitep.head_title")} hint={info("sitep.head_hint")}>
        {page.head_by === "person" ? <p className="text-text-muted m-0 text-xs">{w("sitep.head_by_person")}</p> : null}
        {may ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              act(
                "head",
                () => actions.head(title.trim(), description.trim()),
                () => setSaved(true),
              );
            }}
          >
            <Field
              name="pagina-titulo"
              label={w("sitep.title_label")}
              hint={w("sitep.count", { count: title.trim().length, max: limits.title })}
              maxLength={limits.title}
              required
              value={title}
              onChange={(event) => {
                setTitle(event.target.value.replace(/[\r\n]+/gu, " "));
                setSaved(false);
              }}
            />
            <TextAreaField
              name="pagina-descricao"
              label={w("sitep.description_label")}
              hint={w("sitep.count", { count: description.trim().length, max: limits.description })}
              rows={3}
              maxLength={limits.description}
              required
              value={description}
              onChange={(event) => {
                setDescription(event.target.value.replace(/[\r\n]+/gu, " "));
                setSaved(false);
              }}
            />
            {said?.where === "head" ? <Notice tone="error">{said.text}</Notice> : null}
            {saved ? <Notice tone="success">{w("sitep.saved")}</Notice> : null}
            <span>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={pending || !headChanged || !title.trim() || !description.trim()}
              >
                {pending && !asking ? w("sitep.saving") : w("sitep.head_save")}
              </Button>
            </span>
          </form>
        ) : (
          <dl className="m-0 grid gap-2 text-sm">
            <dt className="text-text-muted text-xs">{w("sitep.title_label")}</dt>
            <dd className="text-text-primary m-0">{page.title}</dd>
            <dt className="text-text-muted text-xs">{w("sitep.description_label")}</dt>
            <dd className="text-text-primary m-0">{page.description}</dd>
          </dl>
        )}
      </Section>

      {page.content ? (
        <Section title={w("sitep.sections_title")}>
          <p className="text-text-primary m-0 text-lg font-bold">{page.content.heading}</p>
          <div className="flex flex-col gap-1">
            <span className="text-text-muted text-xs">{w("sitep.lead")}</span>
            <p className="text-text-primary m-0 text-sm">{page.content.lead}</p>
          </div>
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {blocks.map((block, index) => (
              <li key={block.key} className="border-grey-100 flex flex-col gap-1 rounded-md border p-3">
                <span className="text-text-muted text-xs">{w("sitep.block", { n: index + 1 })}</span>
                {block.heading ? (
                  <span className="text-text-primary text-sm font-semibold">{block.heading}</span>
                ) : null}
                <p className="text-text-secondary-dark m-0 line-clamp-3 text-sm">{blockText(block)}</p>
                {may ? askForm(block.key, block.key) : null}
              </li>
            ))}
          </ol>
          {may ? askForm("page", null) : null}
          <p className="text-text-muted m-0 text-xs">{w("sitep.may_err")}</p>
        </Section>
      ) : null}
    </Drawer>
  );
}
