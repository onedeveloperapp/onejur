"use client";

// One slide of a firm's art drawn in the browser (parity MK-053; ONE's art-canvas), with the layout and the painting
// OneJur's server draws the files with, and the same letter (Inter, `public/assets/fonts/inter-latin.woff2`): what a
// person sees is what the file will be. The canvas takes the width of its box and draws as many pixels as the screen
// shows, never the file's 1080. Loaded only when an art is on the screen (the panel's preview and the board's first
// slide import it lazily), so the layout, the painting and the letter never ride on a page with no art.
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../../../ui/cn.ts";
import { artFrameOf, artSlideOf, type ArtRead } from "./art.ts";
import { ART_SIZES, type ArtLogo, type ArtProblem } from "./art-layout.ts";
import { artLogo, drawSlide, laySlide, loadArtFont } from "./art-paint.ts";

const FONT_URL = "/assets/fonts/inter-latin.woff2";
let font: Promise<void> | null = null;

/** The art's letter, loaded once per page. */
function artFont(): Promise<void> {
  font ??= fetch(FONT_URL)
    .then((answer) => {
      if (!answer.ok) throw new Error("font");
      return answer.arrayBuffer();
    })
    .then((bytes) => loadArtFont(bytes))
    .catch((error: unknown) => {
      font = null;
      throw error;
    });
  return font;
}

type Logo = { picture: HTMLImageElement; measured: ArtLogo | null };
const logos = new Map<string, Promise<Logo | null>>();

/** A logo loaded once per address, able to be read (its ink decides a plate under it). */
function artLogoPicture(url: string): Promise<Logo | null> {
  let known = logos.get(url);
  if (!known) {
    known = new Promise((resolve) => {
      const picture = new Image();
      picture.crossOrigin = "anonymous";
      picture.onload = () => resolve({ picture, measured: artLogo(picture) });
      picture.onerror = () => resolve(null);
      picture.src = url;
    });
    logos.set(url, known);
  }
  return known;
}

/**
 * Whether the art's letter and the logo are in hand, and the logo. `lettered` says the letter itself loaded: without
 * it the browser's own letter stands in, and its lines are not the file's.
 */
export function useArtAssets(logoUrl: string | null) {
  const [state, setState] = useState<{ ready: boolean; lettered: boolean; logo: Logo | null }>({
    ready: false,
    lettered: false,
    logo: null,
  });
  useEffect(() => {
    let alive = true;
    void Promise.all([
      artFont().then(
        () => true,
        () => false,
      ),
      logoUrl ? artLogoPicture(logoUrl) : Promise.resolve(null),
    ]).then(([lettered, logo]) => {
      if (alive) setState({ ready: true, lettered, logo });
    });
    return () => {
      alive = false;
    };
  }, [logoUrl]);
  return state;
}

/** What an art is to the drawing: its measure, its texts and the brand it was asked with. */
export type DrawnArt = Pick<ArtRead, "format" | "ratio" | "slides" | "color" | "theme_choice" | "theme" | "firm_name">;

/**
 * What would not fit on each slide (by its place from 0), laid out here in the art's letter with the layout OneJur's
 * server draws with: a screen says which slide does not fit, and why, while the files are drawn. Null while the letter
 * is not in hand (another letter measures other lines), when `enabled` is false, or where the browser cannot measure.
 */
export function useArtForesight(
  art: DrawnArt,
  logoUrl: string | null,
  enabled: boolean,
): Record<number, ArtProblem[]> | null {
  const { ready, lettered, logo } = useArtAssets(logoUrl);
  return useMemo(() => {
    if (!enabled || !ready || !lettered || typeof document === "undefined") return null;
    try {
      const g = document.createElement("canvas").getContext("2d");
      if (!g) return null;
      const foreseen: Record<number, ArtProblem[]> = {};
      art.slides.forEach((slide, index) => {
        const { problems } = laySlide(g, artSlideOf(slide), artFrameOf(art, index, logo?.measured ?? null));
        if (problems.length > 0) foreseen[index] = problems;
      });
      return foreseen;
    } catch {
      return null;
    }
  }, [art, enabled, ready, lettered, logo]);
}

export function ArtCanvas({
  art,
  logoUrl,
  index,
  label,
  className,
}: {
  art: DrawnArt;
  logoUrl: string | null;
  /** The slide, from 0. */
  index: number;
  /** What the slide is, for who cannot see it. */
  label: string;
  className?: string;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(0);
  const { ready, logo } = useArtAssets(logoUrl);
  const size = ART_SIZES[art.ratio];

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    setWidth(Math.round(element.getBoundingClientRect().width));
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => setWidth(Math.round(entries[0]?.contentRect.width ?? 0)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = canvas.current;
    const slide = art.slides[index];
    if (!element || !slide || !ready || width === 0) return;
    const scale = Math.min(1, (width * (window.devicePixelRatio || 1)) / size.width);
    try {
      drawSlide(
        element,
        artSlideOf(slide),
        artFrameOf(art, index, logo?.measured ?? null),
        logo?.picture ?? null,
        scale,
      );
    } catch {
      // A browser that cannot draw leaves the grey box, and its label still says the slide.
    }
  }, [art, index, ready, logo, width, size.width]);

  return (
    <div
      ref={box}
      className={cn("bg-grey-100 relative w-full overflow-hidden rounded-md", className)}
      style={{ aspectRatio: `${size.width} / ${size.height}` }}
    >
      <canvas ref={canvas} role="img" aria-label={label} className="absolute inset-0 block h-full w-full" />
    </div>
  );
}

/** The board card's first slide (the default export, for a lazy import). */
export default function ArtFirstSlide({
  art,
  logoUrl,
  label,
}: {
  art: DrawnArt;
  logoUrl: string | null;
  label: string;
}) {
  return <ArtCanvas art={art} logoUrl={logoUrl} index={0} label={label} className="rounded-sm" />;
}
