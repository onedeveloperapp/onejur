import { redirect } from "next/navigation";
import { read } from "../../../infra/db.ts";
import { currentClaims } from "../../../infra/session.ts";

// The home, for now the proof of the request's path: the verified claims, one transaction, my_viewer and a read in the
// same pipeline. The real home is F7's, after the owner's canvas (D2).
export const dynamic = "force-dynamic";

const NOTES: Record<string, string> = {
  no_firm: "Você ainda não faz parte de um escritório.",
  factor_due: "Confirme o segundo fator para ver o escritório.",
};

export default async function Home() {
  const claims = await currentClaims();
  if (!claims) redirect("/entrar");
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ marks: { platform: number; worker_late: boolean } }[]>`select live.my_marks() as marks`] as const,
  );
  if (!viewer.ok && viewer.code === "session_ended") redirect("/entrar");
  const marks = results[0][0]?.marks;
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-6 py-12">
      <h1 className="text-2xl font-semibold">Início</h1>
      <p>
        {viewer.code === "ok"
          ? `Esperando por você: ${viewer.waiting ?? 0}.`
          : (NOTES[viewer.code] ?? "Algo impede a leitura agora.")}
      </p>
      {marks?.worker_late ? (
        <p className="text-amber-800">O Onejuri está atrasado. O que ele faz sozinho pode demorar um pouco.</p>
      ) : null}
    </main>
  );
}
