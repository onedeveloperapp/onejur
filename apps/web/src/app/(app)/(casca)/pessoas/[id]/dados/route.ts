// A person's data as one file, at their request (parity CA-098): taken by who decides for the firm, recorded in the
// audit by the database. Never cached; the name of the file carries nothing of the person.
import { exportPerson } from "../../../../../../domains/casos/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const claims = await currentClaims();
  if (!claims || !UUID.test(id)) return new Response(null, { status: 404 });
  const data = await exportPerson(claims, id);
  if (!data) return new Response(null, { status: 404 });
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="dados-da-pessoa.json"',
      "Cache-Control": "no-store",
    },
  });
}
