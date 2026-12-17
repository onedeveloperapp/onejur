"use client";

// A piece of the Conteúdo opened by the address (?peca=; parity MK-045 to MK-047, MK-053): where it stands first, then
// its art (the preview loads only when there is one), where it came from, the pauta OneJur wrote, the OAB's check
// beside the AI's reading, and the act its stage asks at the foot: a lawyer approves the very texts and art they read,
// or asks what changes; an approved piece is published by hand, its art downloaded, its caption copied and the post's
// link pasted. What is rare (asking the art before its day, taking the piece out of the board) is in its "⋯". The
// approval and the publication each end in a dialog that says what came of them; the page mounts the panel again only
// when OneJur writes the piece again, so the dialog outlives the read that follows the act. Every word comes said by
// the page; the acts are the page's server actions, bound to the piece.
import { DotsThreeIcon, MegaphoneIcon, SealCheckIcon, XIcon } from "@phosphor-icons/react/ssr";
import { linkFitsNetwork } from "@onejur/rules/conteudo";
import { useRouter } from "next/navigation";
import { lazy, Suspense, useState, useTransition } from "react";
import { ActsMenu, ConfirmButton, type ActsWords, type MenuAct } from "../../../ui/acts-menu.tsx";
import { Button, ButtonLink } from "../../../ui/button.tsx";
import { cn } from "../../../ui/cn.ts";
import { Dialog } from "../../../ui/dialog.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { InfoHint } from "../../../ui/info-hint.tsx";
import { Notice } from "../../../ui/notice.tsx";
import type { ArtThemeKey } from "./art-theme.ts";
import type { ArtTone, PiecePanelView } from "./content-panel.ts";

const ArtPreview = lazy(() => import("./art-preview.tsx"));

type Settled = { code: string | null };

export interface PieceActions {
  approve: (hash: string) => Promise<Settled>;
  change: (value?: string, note?: string) => Promise<Settled>;
  publish: (link: string) => Promise<Settled>;
  /** The art asked now, or again when OneJur could not draw it. */
  artNow: () => Promise<Settled>;
  /** The theme of the firm's arts, and this piece drawn again with it. */
  theme: (theme: ArtThemeKey | null) => Promise<Settled>;
  drop: () => Promise<Settled>;
}

const TURN_DOT = { person: "bg-warning", onejur: "bg-primary", done: "bg-success" } as const;
const TONE_DOT: Record<ArtTone, string> = {
  done: "bg-success",
  onejur: "bg-primary",
  person: "bg-warning",
  failed: "bg-error",
  info: "bg-grey-400",
};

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
    <section className="border-grey-100 flex flex-col gap-2 border-t pt-4">
      <span className="flex items-center gap-2">
        <h3 className="text-text-primary m-0 text-base font-bold">{title}</h3>
        {hint ? <InfoHint text={hint.text} openLabel={hint.open} closeLabel={hint.close} /> : null}
      </span>
      {children}
    </section>
  );
}

export function ContentPiecePanel({
  view,
  closeHref,
  actions,
  lawyer,
  words,
}: {
  view: PiecePanelView;
  closeHref: string;
  actions: PieceActions;
  /** Whether who reads is a partner or a lawyer, who registers their own OAB; nobody else is sent to their account. */
  lawyer: boolean;
  words: Record<string, string>;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  const [link, setLink] = useState("");
  const [tried, setTried] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<"approved" | "published" | null>(null);
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const close = () => router.push(closeHref, { scroll: false });

  const actsWords: ActsWords = {
    back: w("cntp.back"),
    confirm: w("cntp.confirm"),
    save: w("cntp.confirm"),
    working: w("cntp.working"),
    failed: w("error.failed"),
    errors: Object.fromEntries(
      Object.entries(words)
        .filter(([key]) => key.startsWith("error."))
        .map(([key, text]) => [key.slice("error.".length), text]),
    ),
  };
  const approveWords: ActsWords = {
    ...actsWords,
    errors: { ...actsWords.errors, not_allowed: w("cntp.approve_not_allowed") },
  };

  const changeAct: MenuAct = {
    key: "mudar",
    label: w("cntp.change"),
    title: w("cntp.change_title"),
    line: w("cntp.change_line"),
    confirm: w("cntp.change_send"),
    note: { label: w("cntp.change_label"), minLength: 3, maxLength: 1000 },
    run: actions.change,
  };
  const menu: MenuAct[] = [
    ...(view.acts.artNow
      ? [
          {
            key: "arte",
            label: w("cntp.art_now"),
            title: w("cntp.art_now_title"),
            line: view.acts.artNow,
            confirm: w("cntp.art_now"),
            run: actions.artNow,
          },
        ]
      : []),
    ...(view.acts.change && !view.approval && !view.publish ? [changeAct] : []),
    ...(view.acts.drop
      ? [
          {
            key: "tirar",
            label: view.acts.drop,
            title: w("cntp.drop_title"),
            line: w("cntp.drop_line"),
            confirm: view.acts.drop,
            run: actions.drop,
            after: closeHref,
          },
        ]
      : []),
  ];

  // What holds the publication is said in the field, checked as the person types once they pressed it.
  const linkProblem = (() => {
    if (!view.publish) return null;
    if (link.trim() === "") return view.publish.linkMissing;
    if (!/^https:\/\//i.test(link.trim())) return w("error.link_invalid");
    return linkFitsNetwork(link, view.publish.network) ? null : w("error.link_wrong_network");
  })();
  const publish = () => {
    setSaid(null);
    setTried(true);
    if (linkProblem) return;
    start(async () => {
      const result = await actions.publish(link.trim()).catch(() => ({ code: "failed" }));
      if (result.code) setSaid(words[`error.${result.code}`] ?? w("error.failed"));
      else setOutcome("published");
    });
  };
  const settle = () => {
    setOutcome(null);
    router.refresh();
  };

  const askAgain = () => {
    setAsked(null);
    start(async () => {
      const result = await actions.artNow().catch(() => ({ code: "failed" }));
      if (result.code) setAsked(words[`error.${result.code}`] ?? w("error.failed"));
      else router.refresh();
    });
  };

  const copy = (text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => setCopied("done"))
      .catch(() => setCopied("failed"));
  };

  const footer = view.approval ? (
    <div className="flex flex-col gap-2">
      {view.approval.line ? (
        <p className="text-text-secondary-dark m-0 text-sm">
          {view.approval.line}{" "}
          {view.approval.registerHref && lawyer ? (
            <a
              className="text-primary font-semibold"
              href={view.approval.registerHref}
              target="_blank"
              rel="noreferrer"
            >
              {w("cnts.no_lawyer_go")}
            </a>
          ) : null}
        </p>
      ) : null}
      <span className="flex flex-wrap gap-2">
        {view.approval.can ? (
          <ConfirmButton
            variant="primary"
            words={approveWords}
            act={{
              key: "aprovar",
              label: w("cntp.approve"),
              title: w("cntp.approve_title"),
              line: view.approval.confirm,
              confirm: w("cntp.approve"),
              run: async () => {
                const result = await actions.approve(view.approval!.hash);
                if (!result.code) setOutcome("approved");
                return result;
              },
            }}
          />
        ) : null}
        {view.acts.change ? <ConfirmButton variant="outline" words={actsWords} act={changeAct} /> : null}
      </span>
    </div>
  ) : view.publish ? (
    <div className="flex flex-col gap-2">
      {said ? (
        <p role="status" className="text-text-primary flex items-center gap-2 text-sm font-semibold">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {said}
        </p>
      ) : null}
      <span className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={publish}>
          {pending ? w("cntp.working") : w("cntp.publish")}
        </Button>
        {view.acts.change ? <ConfirmButton variant="outline" words={actsWords} act={changeAct} /> : null}
      </span>
    </div>
  ) : null;

  return (
    <>
      <Drawer
        title={view.heading}
        closeLabel={w("cntp.close")}
        closeIcon={<XIcon size={22} aria-hidden />}
        onClose={close}
        footer={footer}
        wide
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="text-text-primary m-0 text-lg font-bold">{view.title}</p>
            <span className="flex items-start gap-1.5">
              <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", TURN_DOT[view.turn])} />
              <span className="text-text-primary text-sm">{view.standing}</span>
            </span>
          </div>
          <ActsMenu
            label={w("cntp.acts")}
            icon={<DotsThreeIcon size={22} aria-hidden />}
            acts={menu}
            words={actsWords}
          />
        </div>

        {view.changeAsked ? <Notice tone="info">{view.changeAsked}</Notice> : null}

        {view.facts.length > 0 ? (
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            {view.facts.map((fact) => (
              <div key={fact.name} className="flex min-w-0 flex-col">
                <dt className="text-text-muted text-xs">{fact.name}</dt>
                <dd className="text-text-primary m-0 text-sm font-semibold">{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        {view.approved ? (
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2">
            {view.approved.by ? (
              <div className="flex min-w-0 flex-col">
                <dt className="text-text-muted text-xs">{w("cntp.approved_by")}</dt>
                <dd className="text-text-primary m-0 text-sm font-semibold">{view.approved.by}</dd>
              </div>
            ) : null}
            <div className="flex min-w-0 flex-col">
              <dt className="text-text-muted text-xs">{w("cntp.approved_when")}</dt>
              <dd className="text-text-primary m-0 text-sm font-semibold">{view.approved.when}</dd>
            </div>
            {view.approved.art ? (
              <div className="flex min-w-0 flex-col">
                <dt className="text-text-muted text-xs">{w("cntp.approved_art")}</dt>
                <dd className="text-text-primary m-0 text-sm font-semibold">{view.approved.art}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}

        {view.published ? (
          <p className="m-0 text-sm">
            <a className="text-primary font-semibold" href={view.published.href} target="_blank" rel="noreferrer">
              {w("cntp.published_link")}
            </a>
          </p>
        ) : null}

        {view.publish ? (
          <Section title={view.publish.title}>
            <ol className="m-0 flex list-decimal flex-col gap-3 pl-5 text-sm">
              <li>
                <span className="text-text-primary font-semibold">{w("cntp.step_image")}</span>
                <p className="text-text-secondary-dark m-0">{view.publish.imageLine}</p>
              </li>
              <li className="flex flex-col gap-2">
                <span className="text-text-primary font-semibold">{w("cntp.step_caption")}</span>
                <p className="bg-grey-50 text-text-primary m-0 rounded-md p-3 whitespace-pre-line">
                  {view.publish.caption}
                </p>
                <span className="flex flex-wrap items-center gap-3">
                  <Button size="sm" variant="outline" onClick={() => copy(view.publish!.caption)}>
                    {w("cntp.copy")}
                  </Button>
                  <span role="status" className="text-text-muted text-xs">
                    {copied === "done" ? w("cntp.copied") : copied === "failed" ? w("cntp.copy_failed") : ""}
                  </span>
                </span>
              </li>
              {view.publish.postLine ? (
                <li>
                  <span className="text-text-primary font-semibold">{view.publish.postLine}</span>
                </li>
              ) : null}
              <li className="flex flex-col gap-2">
                <span className="text-text-primary font-semibold">{w("cntp.step_link")}</span>
                <Field
                  name="link-do-post"
                  label={w("cntp.link_label")}
                  hint={view.publish.linkHint}
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  maxLength={500}
                  value={link}
                  error={tried ? linkProblem : null}
                  onChange={(event) => setLink(event.target.value)}
                />
              </li>
            </ol>
            <p className="text-text-muted m-0 text-xs">{w("cntp.meta_note")}</p>
          </Section>
        ) : null}

        {view.art ? (
          <Section title={w("arte.title")}>
            {view.art.draw ? (
              <Suspense
                fallback={
                  <div
                    className="bg-grey-100 w-full max-w-sm self-center rounded-md"
                    style={{ aspectRatio: view.art.draw.art.ratio.replace(":", " / ") }}
                    aria-hidden
                  />
                }
              >
                <ArtPreview view={{ ...view.art, draw: view.art.draw }} words={words} chooseTheme={actions.theme} />
              </Suspense>
            ) : (
              <span className="flex items-start gap-2 text-sm">
                <span
                  aria-hidden
                  className={cn("mt-1.5 size-2 shrink-0 rounded-full", TONE_DOT[view.art.state.tone])}
                />
                <span className="text-text-primary">{view.art.state.line}</span>
              </span>
            )}
            {view.art.retry ? (
              <span className="flex flex-wrap items-center gap-3">
                <Button size="sm" variant="outline" disabled={pending} onClick={askAgain}>
                  {pending ? w("cntp.working") : view.art.retry}
                </Button>
                {asked ? (
                  <span role="status" className="text-text-primary text-sm">
                    {asked}
                  </span>
                ) : null}
              </span>
            ) : null}
          </Section>
        ) : null}

        <Section
          title={w("cntp.origin_title")}
          hint={
            view.origin.request
              ? undefined
              : { text: w("cntp.origin_hint"), open: w("cntp.info_open"), close: w("cntp.info_close") }
          }
        >
          <p className="text-text-secondary-dark m-0 text-sm">{view.origin.line}</p>
          {view.origin.request ? (
            <blockquote className="border-grey-100 text-text-primary m-0 border-l-4 pl-3 text-sm">
              {view.origin.request}
            </blockquote>
          ) : null}
          {view.origin.examples.length > 0 ? (
            <ul className="text-text-primary m-0 flex list-disc flex-col gap-1 pl-5 text-sm">
              {view.origin.examples.map((example) => (
                <li key={example}>{example}</li>
              ))}
            </ul>
          ) : null}
        </Section>

        {view.pauta ? (
          <Section title={w("cntp.pauta_title")}>
            <p className="text-text-muted m-0 text-xs">{w("cntp.pauta_hint")}</p>
            <div className="flex flex-col gap-1">
              <span className="text-text-muted text-xs">{w("cntp.hook")}</span>
              <p className="text-text-primary m-0 text-base font-bold">{view.pauta.hook}</p>
            </div>
            <span className="text-text-muted text-xs">{w("cntp.slides")}</span>
            <ol className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
              {view.pauta.slides.map((slide) => (
                <li key={slide.key} className="border-grey-100 flex flex-col gap-1 rounded-md border p-3">
                  <span className="text-text-muted text-xs">{slide.head}</span>
                  {slide.label ? (
                    <span className="text-text-secondary-dark text-xs font-semibold">{slide.label}</span>
                  ) : null}
                  <span className="text-text-primary text-sm font-bold">{slide.title}</span>
                  {slide.lines.map((line) => (
                    <span key={line} className="text-text-primary text-sm">
                      {line}
                    </span>
                  ))}
                  {slide.cards.length > 0 ? (
                    <ul className="m-0 flex list-none flex-col gap-1 p-0">
                      {slide.cards.map((card) => (
                        <li key={`${card.title}-${card.text}`} className="text-text-primary text-sm">
                          <span className="font-semibold">{card.title}</span> {card.text}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {slide.figure ? (
                    <span className="text-text-primary text-sm">
                      <span className="font-bold">{slide.figure.value}</span> {slide.figure.caption}
                      {slide.figure.source ? (
                        <span className="text-text-muted block text-xs">{slide.figure.source}</span>
                      ) : null}
                    </span>
                  ) : null}
                </li>
              ))}
            </ol>
            <span className="text-text-muted text-xs">{w("cntp.caption")}</span>
            <p className="text-text-primary m-0 text-sm whitespace-pre-line">{view.pauta.caption}</p>
          </Section>
        ) : view.notWritten ? (
          <Section title={w("cntp.pauta_title")}>
            <p className="text-text-secondary-dark m-0 text-sm">{view.notWritten}</p>
          </Section>
        ) : null}

        {view.check ? (
          <Section title={w("cntp.check_title")}>
            <p className="text-text-muted m-0 text-xs">{view.check.rule}</p>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {view.check.lines.map((line) => (
                <li key={line.key} className="flex flex-col gap-0.5">
                  <span className="flex items-start gap-2 text-sm">
                    <span
                      aria-hidden
                      className={cn(
                        "mt-1.5 size-2 shrink-0 rounded-full",
                        line.found.length > 0 ? "bg-warning" : "bg-success",
                      )}
                    />
                    <span className="text-text-primary">
                      {line.text} <span className="text-text-muted text-xs">{line.article}</span>
                    </span>
                  </span>
                  {line.found.map((found) => (
                    <span key={found} className="text-text-primary pl-4 text-sm font-semibold">
                      {found}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
            {view.check.swaps.length > 0 ? (
              <ul className="text-text-secondary-dark m-0 flex list-disc flex-col gap-1 pl-5 text-sm">
                {view.check.swaps.map((swap) => (
                  <li key={swap}>{swap}</li>
                ))}
              </ul>
            ) : null}
            <div className="bg-grey-50 flex flex-col gap-1 rounded-md p-3">
              <p className="text-text-primary m-0 text-sm font-semibold">{view.check.ai.line}</p>
              {view.check.ai.points.map((point) => (
                <p key={`${point.trecho}-${point.motivo}`} className="text-text-primary m-0 text-sm">
                  &ldquo;{point.trecho}&rdquo;: {point.motivo}
                </p>
              ))}
              <p className="text-text-muted m-0 text-xs">{w("cntp.ai_note")}</p>
            </div>
          </Section>
        ) : null}
      </Drawer>
      <Dialog
        open={outcome !== null}
        onClose={settle}
        title={outcome === "published" ? w("cntp.outcome_published_title") : w("cntp.outcome_approved_title")}
        footer={<Button onClick={settle}>{w("cntp.outcome_close")}</Button>}
      >
        <span className="text-success flex justify-center">
          {outcome === "published" ? <MegaphoneIcon size={48} aria-hidden /> : <SealCheckIcon size={48} aria-hidden />}
        </span>
        {outcome === "published" ? (
          <>
            <p className="text-text-primary m-0 text-sm">{w("cntp.outcome_published_line")}</p>
            <p className="m-0 text-sm">
              <a className="text-primary font-semibold" href={link.trim()} target="_blank" rel="noreferrer">
                {w("cntp.published_link")}
              </a>
            </p>
          </>
        ) : (
          <>
            <p className="text-text-primary m-0 text-sm">{w("cntp.outcome_approved_line")}</p>
            <p className="text-text-primary m-0 text-sm">{w("cntp.outcome_approved_next")}</p>
          </>
        )}
      </Dialog>
    </>
  );
}

/** The panel of a piece the board no longer holds: said, with the way back. */
export function ContentPieceGone({ closeHref, words }: { closeHref: string; words: Record<string, string> }) {
  const router = useRouter();
  return (
    <Drawer
      title={words["cntp.gone_title"] ?? ""}
      closeLabel={words["cntp.close"] ?? ""}
      closeIcon={<XIcon size={22} aria-hidden />}
      onClose={() => router.push(closeHref, { scroll: false })}
    >
      <p className="text-text-secondary-dark m-0 text-sm">{words["cntp.not_found"]}</p>
      <ButtonLink href={closeHref} variant="outline" size="sm" scroll={false}>
        {words["cntp.close"]}
      </ButtonLink>
    </Drawer>
  );
}
