// A piece's art drawn on OneJur's server (parity MK-050 to MK-052; the canvas of the Artes agreed on 2026-12-07; ONE's
// lib/content-art/work.ts): each slide's texts checked against the OAB's rule (a slide with a finding is never drawn),
// laid out and painted by the service render (the same code the preview a person sees runs), each slide kept as the
// JPEG a feed takes, a carousel also as one PDF (LinkedIn's carousel) and one ZIP of its JPEGs, and recorded. A slide
// whose texts, measure and brand did not change since the art drawn before keeps its file. What did not fit is
// recorded slide by slide, for OneJur to shorten: a letter is never made smaller. Nothing of the firm's texts reaches a
// log: ids, codes and counts.
import { createHash } from "node:crypto";
import type { ObjectReader } from "@onejur/storage";
import { detectMime } from "@onejur/documents/detect";
import { measureFile } from "@onejur/documents/measure";
import type { PostImage } from "@onejur/documents/post-image";
import { slidesPdf } from "@onejur/documents/slides-pdf";
import type { FileMeasure } from "@onejur/documents/types";
import { zipFiles } from "@onejur/documents/zip";
import type { ContentSlide } from "@onejur/rules/conteudo";
import { checkPublicity, slideText } from "@onejur/rules/publicity";
import type { Sql, TransactionSql } from "postgres";
import { objectReader } from "../../../infra/storage.ts";
import { firmSimulated } from "../../../infra/stand-in.ts";
import type { JobContext } from "../../../infra/worker/types.ts";
import { type ArtOver, type ArtPainted, artFileNames, artSlideOf } from "../views/art.ts";
import { ART_LAYOUT_VERSION, type ArtFormat, type ArtRatio } from "../views/art-layout.ts";
import { artTheme, type ArtTheme, type ArtThemeKey } from "../views/art-theme.ts";
import { type ArtRenderer, artRenderer } from "./art-render.ts";

/** What worker.art_draw_target gives of the version to draw. */
export interface ArtTarget {
  org_id: string;
  piece_id: string;
  version: number;
  format: ArtFormat;
  ratio: ArtRatio;
  title: string;
  slides: ContentSlide[];
  color: string | null;
  theme_choice: ArtThemeKey | null;
  firm_name: string;
  logo: { file_id: string; path: string; mime: string } | null;
  previous: {
    slide: number;
    file_id: string;
    path: string;
    width: number;
    height: number;
    bytes: number;
    hash: string;
  }[];
}

/** What worker.art_drawn records. */
export type ArtResult =
  | {
      outcome: "pronta";
      theme: ArtThemeKey;
      files: { slide: number; file_id: string; width: number; height: number; bytes: number; hash: string }[];
      pdf: string | null;
      zip: string | null;
    }
  | { outcome: "nao_coube"; theme: ArtThemeKey; over: ArtOver[] }
  | { outcome: "falhou"; problem: "renderer" | "store" | "too_large" | "invalid" };

/** The fingerprint of what a slide is drawn from: its texts, its place, its measure, the brand and the layout. */
export function slideHash(
  target: Pick<ArtTarget, "format" | "ratio" | "slides" | "firm_name" | "logo">,
  index: number,
  theme: ArtTheme,
): string {
  const basis = JSON.stringify({
    layout: ART_LAYOUT_VERSION,
    slide: target.slides[index],
    index,
    total: target.slides.length,
    format: target.format,
    ratio: target.ratio,
    theme,
    firm: target.firm_name,
    logo: target.logo?.file_id ?? null,
  });
  return createHash("sha256").update(basis).digest("hex");
}

/** What the OAB's rule finds in each slide's texts (texto_barrado, with the finding's code). */
export function barredSlides(slides: readonly ContentSlide[]): ArtOver[] {
  const over: ArtOver[] = [];
  slides.forEach((slide, i) => {
    const first = checkPublicity(slideText(slide), { kind: "slide" }).findings[0];
    if (first) over.push({ index: i + 1, reason: "texto_barrado", code: first.code });
  });
  return over;
}

/** What did not fit of each painted slide, counted from 1. */
export const overOf = (painted: readonly ArtPainted[]): ArtOver[] =>
  painted.flatMap((slide) => slide.problems.map((reason) => ({ index: slide.index + 1, reason })));

/** The art's files could not be kept now. */
class StoreTrouble extends Error {}

export interface ArtDrawDeps {
  renderer: ArtRenderer | null;
  store: ObjectReader;
}

/**
 * The drawing of one version (mkt.art_draw): the result to record and the files it made, or null when the version is
 * no longer to be drawn. Throws for another try while the job has tries; on the last, a failure is the result.
 */
export async function drawArt(
  ctx: Pick<JobContext, "signal"> & { sql: Sql },
  artId: string,
  target: ArtTarget,
  deps: ArtDrawDeps,
  lastTry: boolean,
): Promise<{ result: ArtResult; made: string[]; measures: { fileId: string; measure: FileMeasure }[] } | null> {
  const made: string[] = [];
  const measures: { fileId: string; measure: FileMeasure }[] = [];
  const done = (result: ArtResult) => ({ result, made, measures });
  const theme = artTheme(target.color, target.theme_choice);
  const total = target.slides.length;

  // A text the OAB's rule bars is never drawn: OneJur writes it again.
  const barred = barredSlides(target.slides);
  if (barred.length > 0) return done({ outcome: "nao_coube", theme: theme.key, over: barred });
  if (!deps.renderer) {
    if (!lastTry) throw new Error("art_renderer_missing");
    return done({ outcome: "falhou", problem: "renderer" });
  }

  const hashes = target.slides.map((_, i) => slideHash(target, i, theme));
  const before = new Map(target.previous.map((file) => [file.hash, file]));
  const kept = (i: number) => {
    const file = before.get(hashes[i]!);
    return file && file.slide === i + 1 ? file : null;
  };
  const draw = hashes.flatMap((_, i) => (kept(i) ? [] : [i]));

  let logo: string | null = null;
  if (target.logo) {
    const read = await deps.store.read(target.logo.path, ctx.signal);
    if (read.ok) {
      const mime = detectMime(read.bytes);
      if (mime && mime.startsWith("image/")) logo = `data:${mime};base64,${Buffer.from(read.bytes).toString("base64")}`;
    } else if (read.code !== "not_found") {
      if (!lastTry) throw new Error(`storage_${read.code}`);
      return done({ outcome: "falhou", problem: "store" });
    }
  }

  let painted: ArtPainted[];
  try {
    painted = await deps.renderer.render({
      format: target.format,
      ratio: target.ratio,
      slides: target.slides.map(artSlideOf),
      theme,
      firmName: target.firm_name,
      logo,
      draw,
    });
  } catch (error) {
    if (!lastTry) throw error;
    return done({ outcome: "falhou", problem: "renderer" });
  }
  const over = overOf(painted);
  if (over.length > 0) return done({ outcome: "nao_coube", theme: theme.key, over });

  const names = artFileNames(target.title, total);
  const keep = async (name: string, mime: string, bytes: Uint8Array): Promise<string | null> => {
    let place: { file_id: string; path: string } | undefined;
    try {
      [place] = await ctx.sql<{ file_id: string; path: string }[]>`
        select * from worker.art_file_reserve(${artId}::uuid, ${name}, ${mime}, ${bytes.byteLength})`;
    } catch (error) {
      if ((error as { code?: string }).code === "22023") throw new TooLarge();
      throw error;
    }
    if (!place) return null;
    made.push(place.file_id);
    const wrote = await deps.store.write(place.path, bytes, mime, ctx.signal);
    if (!wrote.ok) throw new StoreTrouble(wrote.code);
    measures.push({ fileId: place.file_id, measure: await measureFile(bytes) });
    return place.file_id;
  };

  try {
    const files: Extract<ArtResult, { outcome: "pronta" }>["files"] = [];
    const images: PostImage[] = [];
    for (let i = 0; i < total; i += 1) {
      const previous = kept(i);
      if (previous) {
        const read = await deps.store.read(previous.path, ctx.signal);
        if (!read.ok) throw new StoreTrouble(read.code);
        images.push({ bytes: read.bytes, width: previous.width, height: previous.height });
        files.push({
          slide: i + 1,
          file_id: previous.file_id,
          width: previous.width,
          height: previous.height,
          bytes: previous.bytes,
          hash: hashes[i]!,
        });
        continue;
      }
      const slide = painted[i]!;
      // A slide that fits and came back with no image is one no quality brought under a feed's limit.
      if (!slide.jpeg) return done({ outcome: "falhou", problem: "too_large" });
      const bytes = new Uint8Array(Buffer.from(slide.jpeg, "base64"));
      const fileId = await keep(names.slide(i), "image/jpeg", bytes);
      if (!fileId) return null;
      images.push({ bytes, width: slide.width, height: slide.height });
      files.push({
        slide: i + 1,
        file_id: fileId,
        width: slide.width,
        height: slide.height,
        bytes: bytes.byteLength,
        hash: hashes[i]!,
      });
    }
    let pdf: string | null = null;
    let zip: string | null = null;
    if (target.format === "carrossel" && total > 1) {
      const pdfBytes = await slidesPdf(images, { title: target.title, producer: target.firm_name });
      pdf = await keep(names.pdf, "application/pdf", pdfBytes);
      const zipBytes = zipFiles(images.map((image, i) => ({ name: names.slide(i), bytes: image.bytes })));
      zip = await keep(names.zip, "application/zip", zipBytes);
      if (!pdf || !zip) return null;
    }
    return done({ outcome: "pronta", theme: theme.key, files, pdf, zip });
  } catch (error) {
    if (error instanceof TooLarge) return done({ outcome: "falhou", problem: "too_large" });
    if (error instanceof StoreTrouble) {
      if (!lastTry) throw new Error("storage_trouble", { cause: error });
      return done({ outcome: "falhou", problem: "store" });
    }
    throw error;
  }
}

/** A file larger than its purpose takes, refused at its reservation. */
class TooLarge extends Error {}

/** The job mkt.art_draw: the version drawn, and what came of it recorded with each new file's measure. */
export async function artDrawJob(ctx: JobContext, tries: number) {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: ArtTarget | null }[]>`select worker.art_draw_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const renderer = artRenderer(await firmSimulated(ctx.sql, target.org_id));
  const drawn = await drawArt(ctx, id, target, { renderer, store: objectReader() }, ctx.job.attempts >= tries);
  // The version gave its place while it was drawn: what was reserved is forgotten with its reservation.
  if (!drawn) {
    ctx.log("art_stale", { art: id });
    return;
  }
  return async (tx: TransactionSql) => {
    for (const { fileId, measure } of drawn.measures) {
      await tx`select worker.file_measured(${fileId}::uuid, ${measure.sha256}, ${measure.bytes},
        ${measure.detectedMime}, ${measure.pages})`;
    }
    const [done] = await tx<{ r: string }[]>`
      select worker.art_drawn(${id}::uuid, ${tx.json(drawn.result as never)}::jsonb, ${drawn.made}::uuid[]) as r`;
    ctx.log("art_drawn", {
      art: id,
      outcome: done?.r,
      slides: target.slides.length,
      drawn: drawn.made.length,
      problem: drawn.result.outcome === "falhou" ? drawn.result.problem : null,
    });
  };
}
