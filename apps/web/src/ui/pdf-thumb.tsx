"use client";

// The first page of a PDF drawn small, a link that opens it whole (docs/PLANO.md 4.6): what a person sent, seen at a
// glance before they open it. pdf.js (Apache-2.0) draws the page in the browser, loaded only where a thumbnail shows;
// a phone, whose browser draws no PDF in a frame, sees it too. A PDF that cannot be drawn shows the file's icon in the
// same place, the link still there. The closest part is an iframe of the PDF, which a phone does not draw and a
// desktop draws with the viewer's bars.
import { FileTextIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState } from "react";
import { cn } from "./cn.ts";

export function PdfThumb({
  src,
  label,
  width = 120,
  className,
}: {
  /** The PDF's address on this site. */
  src: string;
  /** What the link opens, said to who does not see the page. */
  label: string;
  /** The thumbnail's width in CSS pixels; its height follows the page. */
  width?: number;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    let cancel: (() => void) | null = null;
    void (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        if (!pdfjs.GlobalWorkerOptions.workerPort) {
          pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL("./pdf-worker.ts", import.meta.url), {
            type: "module",
          });
        }
        const loading = pdfjs.getDocument({ url: src });
        const doc = await loading.promise;
        const page = await doc.getPage(1);
        const target = canvas.current;
        if (gone || !target) return void loading.destroy();
        const ratio = window.devicePixelRatio || 1;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: (width / base.width) * ratio });
        target.width = Math.floor(viewport.width);
        target.height = Math.floor(viewport.height);
        const task = page.render({ canvas: target, viewport });
        cancel = () => task.cancel();
        await task.promise;
        void loading.destroy();
        if (!gone) setDrawn(src);
      } catch {
        if (!gone) setFailed(src);
      }
    })();
    return () => {
      gone = true;
      cancel?.();
    };
  }, [src, width]);

  const broken = failed === src;
  return (
    <a
      href={src}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      title={label}
      className={cn(
        "border-grey-200 hover:border-primary focus-visible:outline-primary inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border shadow-sm transition-colors focus-visible:outline-2",
        // While pdf.js draws (a PDF made on request takes seconds), the kit's skeleton pulse, so an empty page never
        // reads as the drawing that failed.
        drawn !== src && failed !== src ? "bg-grey-50 animate-pulse motion-reduce:animate-none" : "bg-background-paper",
        className,
      )}
      // An A4 page's shape until the page is drawn; then the page's own, narrower than `width` where the column is.
      style={{ width, ...(drawn === src ? {} : { aspectRatio: "1 / 1.414" }) }}
    >
      {broken ? (
        <FileTextIcon size={32} aria-hidden className="text-text-muted" />
      ) : (
        <canvas
          ref={canvas}
          aria-hidden
          className={cn(
            "block h-auto w-full transition-opacity motion-reduce:transition-none",
            drawn === src ? "opacity-100" : "opacity-0",
          )}
        />
      )}
    </a>
  );
}
