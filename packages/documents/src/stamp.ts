import { formatVerifyCode } from "@onejur/documents/codes";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import QRCode from "qrcode";

/**
 * The mark every document OneJur issues carries at the foot of each page (parity CA-058; docs/PLANO.md, the names):
 * who issued it, the code, where to check it, and a QR code that opens that address. It is what lets somebody who
 * receives the document confirm that the firm issued it, and what a forged one cannot have. A text written on the
 * firm's paper leaves `STAMP_BAND` points free above the paper's footer for it (`writeOnPaper`'s `foot`).
 */

/** The height, in points, the text leaves free for the mark. */
export const STAMP_BAND = 56;

const QR_SIZE = 40;
const TEXT_SIZE = 7.5;

/** The standard fonts write Latin text only: a character outside it (an emoji in a firm's name) is left out. */
const latinOnly = (text: string): string =>
  [...text.normalize("NFC")]
    .filter((c) => c >= " " && c <= "ÿ" && !(c >= "\u007f" && c <= "\u009f"))
    .join("")
    .replace(/ {2,}/gu, " ");

export interface VerificationMark {
  /** The firm that issues, as its clients know it. */
  firm: string;
  code: string;
  url: string;
  /**
   * False for a paper that is the firm's alone and never names the platform (the client's receipt and statement of
   * account, parity FI-033 and FI-063): the firm still issues it, with the same code and address.
   */
  namesPlatform?: boolean;
}

/** The lines of the mark, as they are printed. */
export const markLines = (mark: VerificationMark): string[] => [
  latinOnly(
    mark.namesPlatform === false
      ? `Documento emitido por ${latinOnly(mark.firm).trim()}.`
      : `Documento emitido por ${mark.firm} pelo OneJur.`,
  ),
  latinOnly(`Confira em ${mark.url}`),
  latinOnly(`Código de verificação: ${formatVerifyCode(mark.code)}`),
];

/**
 * The mark stamped on every page of a PDF. `at` is where the band starts on each page, from its foot (above the
 * paper's footer), the first page's and the others'; `left` is the text's left margin, the first page's and the
 * others'. The same input gives the same bytes.
 */
export async function stampVerification(
  pdfBytes: Uint8Array,
  mark: VerificationMark,
  place: { at: { first: number; rest: number }; left: { first: number; rest: number } } = {
    at: { first: 0, rest: 0 },
    left: { first: 28, rest: 28 },
  },
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(pdfBytes, { updateMetadata: false });
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const qr = await pdf.embedPng(
    await QRCode.toBuffer(mark.url, { type: "png", margin: 0, width: 240, errorCorrectionLevel: "M" }),
  );
  const lines = markLines(mark);
  const ink = rgb(0.25, 0.27, 0.32);
  pdf.getPages().forEach((page, index) => {
    const at = Math.max(0, index === 0 ? place.at.first : place.at.rest);
    const x = Math.max(0, index === 0 ? place.left.first : place.left.rest);
    const y = at + (STAMP_BAND - QR_SIZE) / 2;
    page.drawImage(qr, { x, y, width: QR_SIZE, height: QR_SIZE });
    lines.forEach((line, row) => {
      page.drawText(line, {
        x: x + QR_SIZE + 10,
        y: y + QR_SIZE - TEXT_SIZE - 3 - row * (TEXT_SIZE + 4.5),
        size: TEXT_SIZE,
        font,
        color: ink,
      });
    });
  });
  return pdf.save();
}
