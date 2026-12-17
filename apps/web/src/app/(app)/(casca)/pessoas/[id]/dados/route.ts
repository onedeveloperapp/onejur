// A person's data as one file, at their request (parity CA-098): taken by who decides for the firm, recorded in the
// audit by the database. Never cached; the name of the file carries nothing of the person. The file says first what
// it is (whose data, when, from which firm, that it holds personal data), then the data. A refusal answers 403, and the
// person's page says why in words.
import { casesWords as t, exportPerson } from "../../../../../../domains/casos/index.ts";
import { readFrame } from "../../../../../../domains/plataforma/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

function nameOf(data: object): string {
  const person = (data as { pessoa?: { full_name?: unknown } }).pessoa;
  return typeof person?.full_name === "string" ? person.full_name : "";
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const claims = await currentClaims();
  if (!claims || !UUID.test(id)) return new Response(null, { status: 404 });
  const [data, frame] = await Promise.all([exportPerson(claims, id), readFrame(claims).catch(() => null)]);
  if (!data || typeof data !== "object") return new Response(null, { status: 403 });
  const file = {
    arquivo: t("person.export_file", { name: nameOf(data) }),
    gerado_em: new Date().toISOString(),
    escritorio: frame?.frame.firmName ?? null,
    contem_dados_pessoais: true,
    ...data,
  };
  return new Response(JSON.stringify(file, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="dados-da-pessoa.json"',
      "Cache-Control": "no-store",
    },
  });
}
