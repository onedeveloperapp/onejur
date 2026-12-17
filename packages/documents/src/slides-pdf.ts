import { PDFDocument } from "pdf-lib";
import type { PostImage } from "./post-image.ts";

/**
 * The slides of a carousel, in order, as one PDF (parity MK-050; ONE's 0387): the way LinkedIn takes a carousel, a
 * document post. Every page measures its slide, a pixel per point, and holds the slide's JPEG as it is; the producer is
 * the caller's (the product's name, from its brand).
 */
export async function slidesPdf(
  slides: readonly PostImage[],
  meta: { title?: string; producer: string },
): Promise<Uint8Array> {
  if (slides.length === 0) throw new Error("post_pdf_empty");
  const pdf = await PDFDocument.create();
  if (meta.title) pdf.setTitle(meta.title);
  pdf.setProducer(meta.producer);
  pdf.setCreator(meta.producer);
  for (const slide of slides) {
    const image = await pdf.embedJpg(slide.bytes);
    const page = pdf.addPage([slide.width, slide.height]);
    page.drawImage(image, { x: 0, y: 0, width: slide.width, height: slide.height });
  }
  return pdf.save();
}
