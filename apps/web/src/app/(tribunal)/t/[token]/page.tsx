// The test court (parity TB-105; docs/PLANO.md F6, pronto 3): by the link the operator made for a test firm, a person
// plays the court for that firm's test cases: receives the filings a lawyer's batch sent, giving each a number of 2099
// and the receipt; and takes the steps a small-claims court takes, each written as a publication OneJur reads. It never
// touches a real court nor a case that is not a test. A link that opens nothing answers a real 404, with the way back.
import { GavelIcon, TrayIcon } from "@phosphor-icons/react/ssr";
import { notFound } from "next/navigation";
import {
  readTestCourt,
  tribunaisRefusal as refusal,
  tribunaisWords as t,
  type TribunaisKey,
} from "../../../../domains/tribunais/index.ts";
import { financeiroWords } from "../../../../domains/financeiro/index.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { CourtButton, CourtOutcomeProvider, type CourtWords } from "./court-acts.tsx";

export const metadata = { title: t("testcourt.title") };

const k = (key: string, values?: Record<string, string | number>) => t(key as TribunaisKey, values);
const STEPS = [
  "distribuicao",
  "audiencia",
  "audiencia_realizada",
  "manifestacao",
  "sentenca",
  "sentenca_parcial",
  "sentenca_improcedente",
  "acordo",
  "recurso_re",
  "transito",
  "alvara",
  "arquivamento",
] as const;
const ERRORS = [
  "link_invalid",
  "submission_not_found",
  "not_a_test_case",
  "already",
  "archived",
  "not_distributed",
  "no_hearing",
  "hearing_later",
  "no_judgment",
  "nothing_to_release",
  "not_filed",
];

const JUDGMENTS = ["sentenca", "sentenca_parcial", "sentenca_improcedente", "acordo"];

/** Whether a step may be taken now, as the database checks it: once, before the archive, after what it needs. */
function stepOpen(step: string, done: readonly string[], hearingAt: string | null): boolean {
  if (done.includes(step) || done.includes("arquivamento")) return false;
  const judged = done.some((s) => JUDGMENTS.includes(s));
  if (JUDGMENTS.includes(step)) return done.includes("distribuicao") && !judged;
  if (step === "audiencia" || step === "manifestacao") return done.includes("distribuicao");
  if (step === "audiencia_realizada")
    return done.includes("audiencia") && hearingAt !== null && Date.parse(hearingAt) <= Date.now();
  if (step === "recurso_re" || step === "transito" || step === "arquivamento") return judged;
  if (step === "alvara")
    return (done.includes("transito") || done.includes("acordo")) && !done.includes("sentenca_improcedente");
  return true;
}

function cnjOf(cnj: string): string {
  return `${cnj.slice(0, 7)}-${cnj.slice(7, 9)}.${cnj.slice(9, 13)}.${cnj.slice(13, 14)}.${cnj.slice(14, 16)}.${cnj.slice(16)}`;
}

const when = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(
    new Date(iso),
  );

export default async function TestCourtPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await readTestCourt(token).catch(() => null);
  if (!view) {
    return (
      <>
        <PageHeader title={k("testcourt.title")} />
        <CardFailed what={k("testcourt.title")} />
      </>
    );
  }
  if (!view.found) notFound();
  const words: CourtWords = {
    receive: k("testcourt.receive"),
    received: k("testcourt.received", { number: "{number}" }),
    stepDone: k("testcourt.step_done"),
    receiving: k("acts.receiving"),
    stepping: k("acts.stepping"),
    saidAt: k("queue.said_at", { hour: "{hour}" }),
    failed: k("error.failed"),
    errors: Object.fromEntries(ERRORS.map((code) => [code, refusal(code)])),
  };
  return (
    <>
      <PageHeader title={k("testcourt.title")} />
      <p className="text-text-secondary-dark m-0 text-sm">{k("testcourt.hint", { firm: view.firm ?? "" })}</p>
      {/* The test firm's money as its bank would show it, for the books to import (FI-087). */}
      <a href={`/t/${token}/extrato`} className="text-sm font-semibold" download>
        {financeiroWords("dinheiro.test_statement")}
      </a>
      <CourtOutcomeProvider words={words}>
        <Card>
          <CardTitle>{k("testcourt.waiting")}</CardTitle>
          {(view.waiting ?? []).length === 0 ? (
            <EmptyState
              icon={<TrayIcon size={32} />}
              title={k("testcourt.waiting_none_title")}
              line={k("testcourt.waiting_none")}
            />
          ) : (
            <ul className="flex flex-col">
              {(view.waiting ?? []).map((w) => (
                <li key={w.submission} className="border-grey-100 flex flex-col gap-2 border-b py-3 last:border-b-0">
                  <span className="text-text-primary text-sm font-semibold">
                    {[
                      w.court,
                      w.comarca,
                      k("queue.case", { number: w.case_number ?? "" }),
                      k("testcourt.files", { count: w.files }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <CourtButton token={token} act="receive" target={w.submission} label={words.receive} words={words} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardTitle>{k("testcourt.lawsuits")}</CardTitle>
          {(view.lawsuits ?? []).length === 0 ? (
            <EmptyState
              icon={<GavelIcon size={32} />}
              title={k("testcourt.lawsuits_none")}
              line={k("testcourt.lawsuits_none_line")}
            />
          ) : (
            <ul className="flex flex-col">
              {(view.lawsuits ?? []).map((l) => (
                <li key={l.lawsuit} className="border-grey-100 flex flex-col gap-2 border-b py-3 last:border-b-0">
                  <span className="text-text-primary text-sm font-semibold">
                    {[l.court, cnjOf(l.cnj), k("queue.case", { number: l.case_number ?? "" })].join(" · ")}
                  </span>
                  {l.done.length > 0 ? (
                    <span className="text-text-secondary-dark text-sm">
                      {k("testcourt.done", { steps: l.done.map((s) => k(`testcourt.step.${s}`)).join(", ") })}
                    </span>
                  ) : null}
                  {l.hearing_at ? (
                    <span className="text-text-secondary-dark text-sm">
                      {k("testcourt.hearing_at", { when: when(l.hearing_at) })}
                    </span>
                  ) : null}
                  <span className="flex flex-wrap gap-2">
                    {STEPS.filter((s) => stepOpen(s, l.done, l.hearing_at)).map((s) => (
                      <CourtButton
                        key={s}
                        token={token}
                        act="step"
                        target={l.lawsuit}
                        step={s}
                        label={k(`testcourt.step.${s}`)}
                        words={words}
                      />
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </CourtOutcomeProvider>
    </>
  );
}
