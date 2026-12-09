import { notFound, redirect } from "next/navigation";
import { read } from "../../../infra/db.ts";
import { LiveMarks } from "../../../infra/live/live-marks.tsx";
import { authClient, browserConfig, currentClaims } from "../../../infra/session.ts";

// The kit's page (docs/PLANO.md F0): only in development, never published. Today it shows the life of a screen: the
// firm's marks, read with my_viewer in one transaction, and the page re-reading itself when another tab moves them.
export const dynamic = "force-dynamic";

const TOPICS = ["atencao", "equipe", "configuracao", "ledger"] as const;

export default async function Kit() {
  if (process.env.KIT_PAGE !== "on") notFound();
  const claims = await currentClaims();
  if (!claims) redirect("/entrar");
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<
          { marks: { firm: Record<string, number>; platform: number; worker_late: boolean } }[]
        >`select live.my_marks() as marks`,
        tx<{ kind: string; subject_id: string }[]>`select kind, subject_id from api.my_attention()`,
      ] as const,
  );
  const marks = results[0][0]?.marks;
  const config = browserConfig();
  const session = await (await authClient())?.auth.getSession();
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-12">
      <h1 className="text-2xl font-semibold">Kit</h1>
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">As marcas do escritório</h2>
        <ul className="grid grid-cols-2 gap-2 text-sm">
          {TOPICS.map((topic) => (
            <li key={topic} className="rounded border border-neutral-200 bg-white px-3 py-2">
              {topic}: {marks?.firm[topic] ?? 0}
            </li>
          ))}
        </ul>
        <p className="text-sm text-neutral-600">
          Esperando: {viewer.waiting ?? 0}. Revisão da plataforma: {marks?.platform ?? 0}.
          {marks?.worker_late ? " O Onejuri está atrasado." : ""}
        </p>
        <p className="text-sm text-neutral-600">Avisos abertos: {results[1].length}.</p>
      </section>
      {config && viewer.org_id ? (
        <LiveMarks
          url={config.url}
          publishableKey={config.publishableKey}
          token={session?.data.session?.access_token ?? null}
          org={viewer.org_id}
          topics={TOPICS}
          initial={marks?.firm ?? {}}
        />
      ) : null}
    </main>
  );
}
