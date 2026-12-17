"use client";

// A piece's art as the firm checks it (parity MK-050 to MK-054; the canvas of the Artes agreed on 2026-12-07; ONE's
// art-preview): first where the drawing stands, what did not fit, slide by slide, as the server found it or, while it
// draws, as the same layout foresees here, and what OneJur checked; then the slides drawn in the browser with the code
// OneJur's server draws the files with, one at a time (opened on the first that does not fit) or all of them; the
// files to download (each slide's JPEG, a carousel's ZIP and its PDF for LinkedIn, each by an address of one minute);
// and, for who manages the firm, the theme of its arts. A text that does not fit is OneJur's to shorten: the line says
// so, and asks the person only once OneJur's rounds are spent.
// Loaded when the panel opens on a piece with an art (the default export, for a lazy import).
import { CaretLeftIcon, CaretRightIcon, DownloadSimpleIcon } from "@phosphor-icons/react/ssr";
import { useState, useTransition } from "react";
import { Button, buttonClass } from "../../../ui/button.tsx";
import { cn } from "../../../ui/cn.ts";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { slideWords } from "./art.ts";
import { ArtCanvas, useArtAssets, useArtForesight } from "./art-canvas.tsx";
import type { ArtThemeKey } from "./art-theme.ts";
import type { ArtTone, PanelArt } from "./content-panel.ts";

type Settled = { code: string | null };

const TONE_DOT: Record<ArtTone, string> = {
  done: "bg-success",
  onejur: "bg-primary",
  person: "bg-warning",
  failed: "bg-error",
  info: "bg-grey-400",
};

function Line({ tone, children }: { tone: ArtTone; children: React.ReactNode }) {
  return (
    <span className="flex items-start gap-2 text-sm">
      <span
        aria-hidden
        className={cn("mt-1.5 size-2 shrink-0 rounded-full", TONE_DOT[tone], tone === "onejur" && "animate-pulse")}
      />
      <span className="text-text-primary">{children}</span>
    </span>
  );
}

export default function ArtPreview({
  view,
  words,
  chooseTheme,
}: {
  view: PanelArt & { draw: NonNullable<PanelArt["draw"]> };
  words: Record<string, string>;
  chooseTheme: (theme: ArtThemeKey | null) => Promise<Settled>;
}) {
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  const { art, logoUrl, foresee } = view.draw;
  const total = art.slides.length;
  // The slide shown: the one the person chose, else the first that does not fit, else the cover.
  const [index, setIndex] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const [said, setSaid] = useState<{ tone: ArtTone; line: string } | null>(null);
  const [choosing, setChoosing] = useState<ArtThemeKey | null | undefined>(undefined);
  const [pending, start] = useTransition();
  const carousel = art.format === "carrossel" && total > 1;
  const { ready, lettered } = useArtAssets(logoUrl);
  const foreseen = useArtForesight(art, logoUrl, foresee);

  const role = (at: number) => {
    const slide = art.slides[at];
    return slide ? w(`arte.role_${slide.role}`) : "";
  };
  const where = (at: number) => w("arte.where", { at: at + 1, total, role: role(at) });
  // What does not fit: what OneJur's server found once it drew (the slides counted from 1), or, while it draws, what
  // the same layout foresees here, so a cut text is said before the files say it.
  const over =
    view.over.length > 0
      ? view.over
      : foreseen
        ? Object.entries(foreseen).flatMap(([at, problems]) =>
            problems.map((reason) => ({ index: Number(at) + 1, reason: reason as string })),
          )
        : [];
  const overAt = (at: number) => over.some((item) => item.index === at + 1);
  const firstOver = over.length > 0 ? Math.min(...over.map((item) => item.index)) - 1 : 0;
  const shown = Math.min(index ?? firstOver, Math.max(0, total - 1));
  const slideFile = view.files?.slides.find((file) => file.index === shown) ?? null;

  const choose = (key: ArtThemeKey | null) => {
    setSaid(null);
    setChoosing(key);
    start(async () => {
      const result = await chooseTheme(key).catch(() => ({ code: "failed" }));
      setSaid(
        result.code
          ? { tone: "failed", line: words[`error.${result.code}`] ?? w("error.failed") }
          : { tone: "onejur", line: w("arte.theme_set") },
      );
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2" role="status">
        <Line tone={view.state.tone}>{view.state.line}</Line>
        {foresee && view.over.length === 0 && over.length > 0 ? (
          <Line tone="info">{w("arte.over_foreseen")}</Line>
        ) : null}
        {over.map((item) => (
          <Line key={`${item.index}-${item.reason}`} tone="info">
            {w("arte.over_line", { where: where(item.index - 1), why: w(`arte.over_${item.reason}`) })}
          </Line>
        ))}
        {view.checks.map((check) => (
          <Line key={check} tone="done">
            {check}
          </Line>
        ))}
        {ready && !lettered ? <Line tone="info">{w("arte.letter_missing")}</Line> : null}
        {said ? <Line tone={said.tone}>{said.line}</Line> : null}
      </div>

      {total > 1 ? (
        <fieldset className="m-0 flex flex-wrap items-center gap-2 border-0 p-0">
          <legend className="sr-only">{w("arte.view")}</legend>
          {(["one", "all"] as const).map((mode) => (
            <Button
              key={mode}
              size="sm"
              variant={(mode === "all") === all ? "outline" : "text"}
              aria-pressed={(mode === "all") === all}
              onClick={() => setAll(mode === "all")}
            >
              {w(mode === "all" ? "arte.view_all" : "arte.view_one")}
            </Button>
          ))}
        </fieldset>
      ) : null}

      {all && total > 1 ? (
        <ol className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3">
          {art.slides.map((slide, at) => (
            <li key={at} className="flex flex-col gap-1">
              <button
                type="button"
                className="cursor-pointer rounded-md border-0 bg-transparent p-0 text-left"
                aria-label={w("arte.open_slide", { where: where(at) })}
                onClick={() => {
                  setIndex(at);
                  setAll(false);
                }}
              >
                <ArtCanvas art={art} logoUrl={logoUrl} index={at} label={slideWords(slide)} />
              </button>
              <span className="text-text-secondary-dark text-xs">
                {overAt(at) ? w("arte.slide_over", { where: where(at) }) : where(at)}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="flex flex-col items-center gap-2">
          <div className={cn("w-full", art.ratio === "9:16" ? "max-w-64" : "max-w-sm")}>
            <ArtCanvas art={art} logoUrl={logoUrl} index={shown} label={slideWords(art.slides[shown])} />
          </div>
          {total > 1 ? (
            <div className="flex items-center gap-2">
              <Button
                variant="text"
                size="sm"
                aria-label={w("arte.previous")}
                disabled={shown === 0}
                onClick={() => setIndex(shown - 1)}
              >
                <CaretLeftIcon size={20} aria-hidden />
              </Button>
              <span className="text-text-secondary-dark min-w-36 text-center text-sm" aria-live="polite">
                {where(shown)}
              </span>
              <Button
                variant="text"
                size="sm"
                aria-label={w("arte.next")}
                disabled={shown >= total - 1}
                onClick={() => setIndex(shown + 1)}
              >
                <CaretRightIcon size={20} aria-hidden />
              </Button>
            </div>
          ) : null}
        </div>
      )}

      {view.files ? (
        <div className="flex flex-wrap gap-2">
          {slideFile && (!all || !carousel) ? (
            <a className={buttonClass("outline", "sm")} href={slideFile.href} rel="noreferrer">
              <DownloadSimpleIcon size={18} aria-hidden />
              {carousel ? w("arte.download_slide") : w("arte.download_image")}
            </a>
          ) : null}
          {carousel && view.files.zip ? (
            <a className={buttonClass("outline", "sm")} href={view.files.zip} rel="noreferrer">
              <DownloadSimpleIcon size={18} aria-hidden />
              {w("arte.download_zip")}
            </a>
          ) : null}
          {carousel && view.files.pdf ? (
            <a className={buttonClass("outline", "sm")} href={view.files.pdf} rel="noreferrer">
              <DownloadSimpleIcon size={18} aria-hidden />
              {w("arte.download_pdf")}
            </a>
          ) : null}
        </div>
      ) : null}

      {view.theme ? (
        <fieldset className="border-grey-100 m-0 flex flex-col gap-2 rounded-md border p-3">
          <legend className="text-text-primary px-1 text-sm font-semibold">{w("arte.theme_label")}</legend>
          <span className="flex flex-wrap gap-2">
            {view.theme.options.map((option) => {
              const chosen = option.key === view.theme!.chosen;
              return (
                <Button
                  key={option.key ?? "auto"}
                  size="sm"
                  variant={chosen ? "outline" : "text"}
                  aria-pressed={chosen}
                  disabled={pending}
                  className={cn(chosen && "border-primary bg-primary-tint")}
                  onClick={() => (chosen ? undefined : choose(option.key))}
                >
                  {pending && choosing === option.key ? w("arte.theme_busy") : option.label}
                </Button>
              );
            })}
          </span>
          <p className="text-text-muted m-0 text-xs">{view.theme.scope}</p>
        </fieldset>
      ) : null}
    </div>
  );
}
