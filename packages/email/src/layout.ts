// The frame of every e-mail OneJur writes: the logo the sender gives, a heading, paragraphs, at most one action and the
// notes at the foot, as HTML with inline styles (an e-mail client ignores stylesheets) and as plain text. Every value is
// escaped here, so a template passes plain strings and never HTML.

/**
 * The light values of packages/design-tokens, in hex because not every e-mail client reads hsl(). Each is named after
 * its token, and apps/web/src/infra/email.test.ts fails when one drifts from the tokens' mirror (rule 13).
 */
export const EMAIL_COLORS = {
  background: "#f9f8f6",
  "background-paper": "#ffffff",
  "text-primary": "#48433d",
  "text-secondary": "#726c65",
  "grey-100": "#e8e6e3",
  primary: "#1074c6",
  "text-contrast": "#ffffff",
} as const;

const FONT = "Arial, Helvetica, sans-serif";

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export interface EmailContent {
  /** The line a mail client shows beside the subject. */
  preview: string;
  heading: string;
  paragraphs: readonly string[];
  action?: { label: string; href: string };
  /** Why the reader receives it, at the foot. */
  notes: readonly string[];
}

/**
 * The image at the top of the card: an absolute address (a mail program reads no other), its words for who sees no
 * image, and the size it is drawn at, given in the attributes too, since some mail programs read no style.
 */
export interface EmailLogo {
  src: string;
  alt: string;
  width: number;
  height: number;
}

export function layout(content: EmailContent, frame: { logo?: EmailLogo | null } = {}): { html: string; text: string } {
  const c = EMAIL_COLORS;
  const logo = frame.logo
    ? `<div style="margin:0 0 24px"><img src="${escapeHtml(frame.logo.src)}" alt="${escapeHtml(frame.logo.alt)}" width="${frame.logo.width}" height="${frame.logo.height}" style="display:block;border:0;width:${frame.logo.width}px;height:${frame.logo.height}px"></div>`
    : "";
  const p = (value: string) =>
    `<p style="margin:0 0 16px;color:${c["text-primary"]};font-size:14px;line-height:22px">${escapeHtml(value)}</p>`;
  const action = content.action
    ? `<p style="margin:24px 0;text-align:center"><a href="${escapeHtml(content.action.href)}" style="display:inline-block;padding:12px 20px;border-radius:6px;background:${c.primary};color:${c["text-contrast"]};font-weight:bold;text-decoration:none">${escapeHtml(content.action.label)}</a></p>`
    : "";
  const notes = content.notes
    .map(
      (note) =>
        `<p style="margin:0 0 4px;color:${c["text-secondary"]};font-size:12px;line-height:18px">${escapeHtml(note)}</p>`,
    )
    .join("");
  const html = [
    '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">',
    `<title>${escapeHtml(content.heading)}</title></head>`,
    `<body style="margin:0;padding:24px 0;background:${c.background};font-family:${FONT}">`,
    `<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(content.preview)}</div>`,
    `<div style="max-width:560px;margin:0 auto;padding:32px;background:${c["background-paper"]};border-radius:8px">`,
    logo,
    `<h1 style="margin:0 0 16px;color:${c["text-primary"]};font-size:20px;line-height:28px">${escapeHtml(content.heading)}</h1>`,
    content.paragraphs.map(p).join(""),
    action,
    `<hr style="border:none;border-top:1px solid ${c["grey-100"]};margin:24px 0">`,
    notes,
    "</div></body></html>",
  ].join("");
  const text = [
    content.heading,
    "",
    ...content.paragraphs.flatMap((paragraph) => [paragraph, ""]),
    ...(content.action ? [`${content.action.label}: ${content.action.href}`, ""] : []),
    ...content.notes,
  ].join("\n");
  return { html, text };
}
