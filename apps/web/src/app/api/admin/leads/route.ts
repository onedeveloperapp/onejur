// The spreadsheet of the site's contacts (parity SP-030), for the operator alone: the first 1.000, newest first, with
// what each wrote; never cached nor sent on as a referrer.
import { NextResponse } from "next/server";
import { readSiteLeads } from "../../../../domains/site/index.ts";
import { currentClaims } from "../../../../infra/session.ts";

export const dynamic = "force-dynamic";

const PRIVATE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
const cell = (value: string) => (/[;"\n]/u.test(value) ? `"${value.replace(/"/gu, '""')}"` : value);

export async function GET() {
  const claims = await currentClaims();
  if (!claims) return NextResponse.json({ code: "no_session" }, { status: 401, headers: PRIVATE });
  const lines: string[] = ["Recebido em;Nome;E-mail;Mensagem;Respondido em"];
  for (let page = 1; page <= 20; page += 1) {
    const read = await readSiteLeads(claims, page).catch(() => null);
    if (!read) return NextResponse.json({ code: "failed" }, { status: 500, headers: PRIVATE });
    if (!read.viewer.ok || !read.leads)
      return NextResponse.json({ code: "not_operator" }, { status: 403, headers: PRIVATE });
    for (const lead of read.leads.items) {
      lines.push([lead.created_at, lead.name, lead.email, lead.message, lead.answered_at ?? ""].map(cell).join(";"));
    }
    if (read.leads.items.length < 50) break;
  }
  return new NextResponse(`\uFEFF${lines.join("\r\n")}\r\n`, {
    headers: {
      ...PRIVATE,
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="contatos-do-site.csv"',
    },
  });
}
