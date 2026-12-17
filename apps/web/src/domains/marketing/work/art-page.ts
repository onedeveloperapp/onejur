// The page OneJur's server opens to draw a firm's art (parity MK-050; ONE's 0387): bundled by worker/build.mjs as
// arte.js, loaded into an empty page of the service render's own browser (worker/render.ts), and asked
// `window.OneJurArte.render(job)`. It lays out every slide (for its checks) with the code the preview a person sees
// runs, paints the ones asked, and gives each back as the JPEG a feed takes (4:4:4, under 8 MB). It reaches nothing
// outside the page: the letter and the logo come with the job.
import { postJpeg } from "@onejur/documents/post-image";
import type { ArtJob, ArtPainted } from "../views/art.ts";
import { artLogo, drawSlide, loadArtFont } from "../views/art-paint.ts";

/** What the service adds to the job: the art's letter, the bytes of Inter's woff2, in base64. */
export type ArtPageJob = ArtJob & { font: string };

declare global {
  interface Window {
    OneJurArte?: { render(job: ArtPageJob): Promise<ArtPainted[]> };
  }
}

function bytesOf(base64: string): ArrayBuffer {
  const text = atob(base64);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return bytes.buffer;
}

function base64Of(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

async function picture(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null;
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

async function render(job: ArtPageJob): Promise<ArtPainted[]> {
  await loadArtFont(bytesOf(job.font));
  const logo = await picture(job.logo);
  const measured = artLogo(logo);
  const canvas = document.createElement("canvas");
  const wanted = new Set(job.draw);
  return job.slides.map((slide, index) => {
    const laid = drawSlide(
      canvas,
      slide,
      {
        format: job.format,
        ratio: job.ratio,
        index,
        total: job.slides.length,
        theme: job.theme,
        firmName: job.firmName,
        logo: measured,
      },
      logo,
    );
    let jpeg: string | null = null;
    if (wanted.has(index) && laid.problems.length === 0) {
      const g = canvas.getContext("2d")!;
      const pixels = g.getImageData(0, 0, canvas.width, canvas.height).data;
      jpeg = base64Of(postJpeg(pixels, canvas.width, canvas.height).bytes);
    }
    return { index, problems: laid.problems, jpeg, width: canvas.width, height: canvas.height };
  });
}

window.OneJurArte = { render };
