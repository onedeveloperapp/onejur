// The simulator of the firm's WhatsApp (WHATSAPP_SIMULATOR; parity AT-006): the page plays a client's phone, served
// only where the simulator is offered, never in production, and for a firm whose simulators the operator keeps on (the
// user, 2026-12-16: the read answers nothing for another). It says it is a simulator and that nothing goes out; the
// client writes to the firm's simulated number and reads the firm's answers, as the firm's attendance writes them.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  atendimentoHour as hour,
  atendimentoPhone as phone,
  atendimentoWords as t,
  readWhatsappSimulator,
} from "../../../../../domains/atendimento/index.ts";
import { standIn } from "../../../../../infra/stand-in.ts";
import { SimulatedPhone } from "./phone.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: t("sim.title"),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export default async function WhatsappSimulatorPage({
  params,
  searchParams,
}: {
  params: Promise<{ numero: string }>;
  searchParams: Promise<Params>;
}) {
  if (!standIn("WHATSAPP_SIMULATOR")) notFound();
  const { numero } = await params;
  const asked = await searchParams;
  const from = one(asked.de).replace(/\D/gu, "").slice(0, 15) || "5562999990000";
  const name = one(asked.nome).slice(0, 120) || "Cliente Exemplo";
  const view = await readWhatsappSimulator(numero, from).catch(() => null);
  if (!view) notFound();
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-8">
      <div className="bg-grey-25 border-grey-100 rounded-lg border px-4 py-3">
        <h1 className="text-text-primary m-0 text-lg font-extrabold">{t("sim.title")}</h1>
        <p className="text-text-secondary-dark m-0 mt-1 text-sm">{t("sim.notice")}</p>
        <p className="text-text-primary m-0 mt-2 text-sm font-semibold">
          {t("sim.to", { firm: view.firm, phone: phone(view.display_phone) })}
        </p>
      </div>
      <section className="bg-background-paper border-grey-100 flex min-h-48 flex-col gap-2 rounded-xl border p-4">
        {view.messages.length === 0 ? (
          <p className="text-text-muted m-0 text-sm">{t("sim.empty")}</p>
        ) : (
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {view.messages.map((message, index) => (
              <li key={index} className={`flex flex-col ${message.direction === "in" ? "items-end" : "items-start"}`}>
                <span
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-sm [overflow-wrap:anywhere] whitespace-pre-line ${message.direction === "in" ? "bg-primary-tint" : "bg-grey-50"}`}
                >
                  {message.body ?? (message.kind === "image" || message.kind === "document" ? t("sim.a_file") : "")}
                </span>
                <span className="text-text-muted text-xs">{hour(message.at)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <SimulatedPhone
        phoneNumberId={numero}
        name={name}
        phone={from}
        words={{
          as: t("sim.as"),
          name: t("sim.name"),
          phone: t("sim.phone"),
          write: t("sim.write"),
          send: t("sim.send"),
          file: t("sim.file"),
          sendFile: t("sim.send_file"),
          failed: t("error.failed"),
        }}
      />
    </main>
  );
}
