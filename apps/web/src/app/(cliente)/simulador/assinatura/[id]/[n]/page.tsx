// The signature platform's stand-in (SIGNATURES_SIMULATOR; parity CA-072): the page a vendor would show the signer,
// served only where the stand-in is offered, never in production, and for a firm whose simulators the operator keeps on
// (the user, 2026-12-16: the read answers nothing for another). It says it is a stand-in and that nothing signed here
// is worth anything; the signer signs or refuses, and the stand-in calls back as a vendor's webhook would.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { casesDay as day, casesWords as t, readSimulator } from "../../../../../../domains/casos/index.ts";
import { standIn } from "../../../../../../infra/stand-in.ts";
import { Answer } from "./answer.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: t("sim.title"),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SimulatorPage({ params }: { params: Promise<{ id: string; n: string }> }) {
  if (!standIn("SIGNATURES_SIMULATOR")) notFound();
  const { id, n } = await params;
  const position = Number(n);
  const view = await readSimulator(id).catch(() => null);
  const signer = Number.isInteger(position) && position >= 1 ? view?.signers[position - 1] : undefined;
  if (!view || !signer) notFound();
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-8">
      <div className="bg-grey-25 border-grey-100 rounded-lg border px-4 py-3">
        <h1 className="text-text-primary m-0 text-lg font-extrabold">{t("sim.title")}</h1>
        <p className="text-text-secondary-dark m-0 mt-1 text-sm">{t("sim.lead")}</p>
      </div>
      <section className="bg-background-paper border-grey-100 flex flex-col gap-3 rounded-xl border p-4">
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-text-muted">{t("sim.document")}</dt>
          <dd className="text-text-primary m-0 font-semibold">{view.title}</dd>
          <dt className="text-text-muted">{t("sim.signer")}</dt>
          <dd className="text-text-primary m-0 font-semibold">{signer.name}</dd>
        </dl>
        <p className="text-text-secondary-dark m-0 text-sm">{t("sim.from", { firm: view.firm })}</p>
        <p className="text-text-primary m-0 text-sm font-semibold">{t(`sim.state.${view.status}`)}</p>
        {signer.signed_at ? (
          <p className="text-text-secondary-dark m-0 text-sm">{t("sim.signed_at", { day: day(signer.signed_at) })}</p>
        ) : null}
        {view.status === "pending" && !signer.signed_at ? (
          <Answer
            id={id}
            position={position}
            words={{
              sign: t("sim.sign"),
              refuse: t("sim.refuse"),
              signed: t("sim.signed"),
              refused: t("sim.refused"),
              failed: t("sim.failed"),
            }}
          />
        ) : null}
      </section>
    </main>
  );
}
