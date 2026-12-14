// The spreadsheet of the lawsuits the DJEN already shows of the firm that no case has (parity TB-033): each number with
// what the DJEN said of it, in the import's own columns, to complete (the client, above all) and import. The person's
// session reads under the firm's rules; never cached nor sent on as a referrer.
import { NextResponse } from "next/server";
import { readDjenLawsuits } from "../../../../domains/casos/index.ts";
import { currentClaims } from "../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
const HEADERS = [
  "Número do processo",
  "Cliente",
  "CPF ou CNPJ do cliente",
  "Parte contrária",
  "Unidade",
  "Observações",
];

const cell = (value: string) => (/[;"\n]/u.test(value) ? `"${value.replace(/"/gu, '""')}"` : value);
const day = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const masked = (cnj: string) =>
  `${cnj.slice(0, 7)}-${cnj.slice(7, 9)}.${cnj.slice(9, 13)}.${cnj.slice(13, 14)}.${cnj.slice(14, 16)}.${cnj.slice(16)}`;

export async function GET() {
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const read = await readDjenLawsuits(claims).catch(() => null);
  if (!read) return NextResponse.json({ code: "failed" }, { status: 500, headers: PRIVATE });
  if (!read.viewer.ok || !read.seen)
    return NextResponse.json({ code: "not_allowed" }, { status: 403, headers: PRIVATE });
  const lines = read.seen.rows.map((r) =>
    [
      masked(r.cnj),
      "",
      "",
      r.passive.join(", "),
      r.unit ?? "",
      [
        r.active.length > 0 ? `Polo ativo: ${r.active.join(", ")}` : null,
        r.class_name,
        `${r.publications} publicações de ${day(r.first_on)} a ${day(r.last_on)}`,
      ]
        .filter(Boolean)
        .join(" · "),
    ]
      .map(cell)
      .join(";"),
  );
  const body = `\uFEFF${[HEADERS.join(";"), ...lines].join("\r\n")}\r\n`;
  return new NextResponse(body, {
    headers: {
      ...PRIVATE,
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="processos-do-djen.csv"',
    },
  });
}
