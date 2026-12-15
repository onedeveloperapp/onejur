// The test court's statement of a test firm's money (FI-087): an OFX file of what a bank would show of its test cases,
// for the books to import and OneJur to read. Only by the test court's link; never cached.
import { readTestStatement, testStatementOfx } from "../../../../../domains/financeiro/index.ts";

export const dynamic = "force-dynamic";

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await readTestStatement(token);
  if (!data) return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
  const day = today();
  return new Response(testStatementOfx(data, day), {
    headers: {
      "content-type": "application/x-ofx; charset=utf-8",
      "content-disposition": `attachment; filename="extrato-tribunal-de-teste-${day}.ofx"`,
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });
}
