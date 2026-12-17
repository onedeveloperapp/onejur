// Who draws a firm's art (parity MK-050; rule 3): OneJur's own browser beside the worker, the service render
// (worker/render.ts), reached at ART_RENDER_URL on the services' own network and by nothing else, which holds no key
// and reaches nothing outside; it answers each slide's checks and JPEG. Where no service stands (a developer's machine,
// the tests), ART_RENDER_FAKE=1 offers the stand-in in its place for a firm on its simulators, which production never
// honours (infra/stand-in.ts): it lays every slide out with the art's own layout and the server's measure of its
// letter, and paints each one the ground of its theme. With neither, there is no renderer, and the art waits for one
// until its tries end.
import { postJpeg } from "@onejur/documents/post-image";
import { firmStandIn } from "../../../infra/stand-in.ts";
import { type ArtJob, type ArtPainted, paintedOf } from "../views/art.ts";
import { ART_SIZES, type ArtLogo, carriesMark, layoutSlide, type Measure } from "../views/art-layout.ts";
import { artWidths } from "./art-widths.ts";

export interface ArtRenderer {
  readonly name: string;
  render(job: ArtJob): Promise<ArtPainted[]>;
}

/** The renderer could not draw now: another try may. */
export class ArtRenderUnavailable extends Error {
  constructor(code: string) {
    super(`art_render_${code}`);
  }
}

/** OneJur's own browser beside the worker: POST /arte with the job, the slides back. */
export function httpArtRenderer(options: { url: string; fetch?: typeof fetch; timeoutMs?: number }): ArtRenderer {
  const call = options.fetch ?? fetch;
  const base = options.url.replace(/\/+$/, "");
  return {
    name: "render",
    async render(job) {
      let response: Response;
      try {
        response = await call(`${base}/arte`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(job),
          signal: AbortSignal.timeout(options.timeoutMs ?? 300_000),
        });
      } catch {
        throw new ArtRenderUnavailable("unreachable");
      }
      if (!response.ok) throw new ArtRenderUnavailable(`status_${response.status}`);
      const painted = paintedOf(await response.json().catch(() => null), job.slides.length);
      if (!painted) throw new ArtRenderUnavailable("answer");
      return painted;
    },
  };
}

// A square logo on its plate: the tallest mark there is, as the measure before the Artes counts it (content-fit.ts).
const LOGO: ArtLogo = { width: 1, height: 1, luminance: null };

/** The stand-in: the art's own layout and checks, each slide painted the ground of its theme. */
export function fakeArtRenderer(measure: Measure = artWidths()): ArtRenderer {
  return {
    name: "fake",
    async render(job) {
      const size = ART_SIZES[job.ratio];
      return job.slides.map((slide, index) => {
        const frame = {
          format: job.format,
          ratio: job.ratio,
          index,
          total: job.slides.length,
          theme: job.theme,
          firmName: job.firmName,
          logo: job.logo && carriesMark({ format: job.format, index, total: job.slides.length }) ? LOGO : null,
        };
        const laid = layoutSlide(slide, frame, measure);
        let jpeg: string | null = null;
        if (job.draw.includes(index) && laid.problems.length === 0) {
          const pixels = new Uint8ClampedArray(size.width * size.height * 4);
          const n = Number.parseInt(job.theme.bg.slice(1), 16);
          for (let i = 0; i < pixels.length; i += 4) {
            pixels[i] = (n >> 16) & 255;
            pixels[i + 1] = (n >> 8) & 255;
            pixels[i + 2] = n & 255;
            pixels[i + 3] = 255;
          }
          jpeg = Buffer.from(postJpeg(pixels, size.width, size.height).bytes).toString("base64");
        }
        return { index, problems: laid.problems, jpeg, width: size.width, height: size.height };
      });
    },
  };
}

let replaced: ArtRenderer | null | undefined;

/** Who draws a firm's art, for a firm whose switch is `simulated`, or null where nobody stands. */
export function artRenderer(simulated: boolean): ArtRenderer | null {
  if (replaced !== undefined) return replaced;
  const url = process.env.ART_RENDER_URL?.trim();
  if (url) return httpArtRenderer({ url });
  return firmStandIn("ART_RENDER_FAKE", simulated) ? fakeArtRenderer() : null;
}

/** Only the seam tests replace the renderer; undefined goes back to the environment's. */
export function replaceArtRenderer(next: ArtRenderer | null | undefined): void {
  replaced = next;
}
