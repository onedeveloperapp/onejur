// The preview of the firm's site (parity MK-062): every page drawn now from the facts and the words as they stand, as
// the worker would build the next version, for a person of the firm. It is served under a sandbox with no script, no
// form and no other site's frame, never cached and never indexed; its links stay inside the preview, and an image
// (the logo, a photo) opens through a signed address of a few minutes of the firm's own file. A page OneJur still
// writes stays out, as it would of the version built now.
import { renderNotFound, renderPage } from "@onejur/site/render";
import {
  insidePreview,
  marketingWords as t,
  readSiteFacts,
  readSitePreview,
  siteInput,
  type StoredRow,
} from "../../../../../../../domains/marketing/index.ts";
import { currentClaims } from "../../../../../../../infra/session.ts";
import { objectStore } from "../../../../../../../infra/storage.ts";

export const dynamic = "force-dynamic";

const PREFIX = "/marketing/site/previa";
const SANDBOX = [
  "sandbox allow-popups allow-popups-to-escape-sandbox",
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  "img-src 'self' https: data:",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
].join("; ");
const PRIVATE = {
  "content-security-policy": SANDBOX,
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow",
  "referrer-policy": "no-referrer",
};
/** Long enough to draw the page, short enough not to be passed on. */
const IMAGE_SECONDS = 300;

function said(text: string, status: number): Response {
  return new Response(text, { status, headers: { ...PRIVATE, "content-type": "text/plain; charset=utf-8" } });
}

export async function GET(request: Request, { params }: { params: Promise<{ caminho?: string[] }> }) {
  const { caminho } = await params;
  const claims = await currentClaims();
  if (!claims) return said(t("error.no_session"), 401);
  const { viewer, answer } = await readSitePreview(claims);
  if (!viewer.ok) return said(t("error.no_session"), 403);
  const origin = new URL(request.url).origin;
  const read = readSiteFacts(answer, (token) => `${origin}/vaga/${encodeURIComponent(token)}`);
  const pages = (answer as { pages?: StoredRow[] } | null)?.pages ?? [];
  if (!read || pages.length === 0) return said(t("site.preview_none"), 404);
  const wanted = `/${(caminho ?? []).map((part) => decodeURIComponent(part)).join("/")}`.replace(/\/+$/u, "") || "/";

  const image = read.images.find((one) => one.path === wanted);
  if (image) {
    const signed = await objectStore().signDownload(image.storagePath, IMAGE_SECONDS);
    if (!signed.ok) return said(t("error.failed"), signed.code === "not_found" ? 404 : 503);
    return Response.redirect(signed.url, 303);
  }

  const input = siteInput(read.facts, pages);
  const page = input.pages.find((one) => one.path === wanted);
  const options = { origin: `${origin}${PREFIX}`, preview: true };
  const html = page ? renderPage(page, input, options) : renderNotFound(input);
  return new Response(insidePreview(html, PREFIX), {
    status: page ? 200 : 404,
    headers: { ...PRIVATE, "content-type": "text/html; charset=utf-8" },
  });
}
