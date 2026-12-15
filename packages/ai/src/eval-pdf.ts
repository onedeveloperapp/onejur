// A small PDF drawn from lines of text, for the invented documents of the evaluation sets (an identity, a proof of
// address, a model of the firm): the set keeps the words a person reviews, never a binary file, and the model reads a
// PDF with a text layer, as one a person sends. Deterministic: the same lines are always the same bytes.

/** Windows-1252 for the characters above Latin-1 that a Portuguese text uses; any other becomes "?". */
const WIN_ANSI: Record<string, number> = {
  "€": 0x80,
  "‚": 0x82,
  "„": 0x84,
  "…": 0x85,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "•": 0x95,
  "–": 0x96,
  "—": 0x97,
  º: 0xba,
  ª: 0xaa,
};

function winAnsi(text: string): number[] {
  const bytes: number[] = [];
  for (const char of text.normalize("NFC")) {
    const code = char.codePointAt(0) ?? 0x3f;
    if (code === 0x09) bytes.push(0x20);
    else if (code >= 0x20 && code <= 0x7e) bytes.push(code);
    else if (code >= 0xa0 && code <= 0xff) bytes.push(code);
    else bytes.push(WIN_ANSI[char] ?? 0x3f);
  }
  return bytes;
}

/** A PDF literal string: the bytes, with the three characters it reserves escaped. */
function literal(text: string): number[] {
  const out: number[] = [0x28];
  for (const byte of winAnsi(text)) {
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) out.push(0x5c);
    out.push(byte);
  }
  out.push(0x29);
  return out;
}

const ascii = (text: string): number[] => Array.from(text, (char) => char.charCodeAt(0));

const LINES_PER_PAGE = 48;

/**
 * The PDF of the pages given, each a list of lines (a page longer than fits is carried on to the next), in Helvetica
 * at 11 points on an A4 page, as base64.
 */
export function pdfFromLines(pages: readonly (readonly string[])[]): string {
  const sheets: string[][] = [];
  for (const page of pages.length > 0 ? pages : [[]]) {
    for (let start = 0; start === 0 || start < page.length; start += LINES_PER_PAGE) {
      sheets.push(page.slice(start, start + LINES_PER_PAGE));
    }
  }

  const objects: number[][] = [];
  const pageIds = sheets.map((_, index) => 4 + index * 2);
  objects.push(ascii("<< /Type /Catalog /Pages 2 0 R >>"));
  objects.push(
    ascii(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${sheets.length} >>`),
  );
  objects.push(ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
  for (const [index, lines] of sheets.entries()) {
    const content: number[] = ascii("BT /F1 11 Tf 14 TL 56 790 Td\n");
    for (const line of lines) content.push(...literal(line), ...ascii(" Tj T*\n"));
    content.push(...ascii("ET"));
    objects.push(
      ascii(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${
          pageIds[index]! + 1
        } 0 R >>`,
      ),
    );
    objects.push([...ascii(`<< /Length ${content.length} >>\nstream\n`), ...content, ...ascii("\nendstream")]);
  }

  const bytes: number[] = ascii("%PDF-1.4\n");
  const offsets: number[] = [];
  for (const [index, body] of objects.entries()) {
    offsets.push(bytes.length);
    bytes.push(...ascii(`${index + 1} 0 obj\n`), ...body, ...ascii("\nendobj\n"));
  }
  const xref = bytes.length;
  bytes.push(...ascii(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`));
  for (const offset of offsets) bytes.push(...ascii(`${String(offset).padStart(10, "0")} 00000 n \n`));
  bytes.push(...ascii(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  return Buffer.from(bytes).toString("base64");
}

/** How many pages a PDF's bytes declare: for the bound of what reading it may cost. */
export function pdfPages(dataBase64: string): number {
  const text = Buffer.from(dataBase64, "base64").toString("latin1");
  return Math.max(1, (text.match(/\/Type\s*\/Page(?![s\w])/gu) ?? []).length);
}
