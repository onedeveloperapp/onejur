// What a case shows under its head (the review of 2026-12-17, caso-2 and caso-7): the top that does not change, then
// the cards in six tabs in the order of the case's way, each tab counting what waits the firm in it (the top's lines).
// The page opens on ?aba=, else where the firm is asked something first, else on the tab of the case's step. The page
// follows every topic its cards read, so a batch, a deadline or a publication that moves updates the open case.
import type { CaseStep, CaseTab } from "@onejur/rules/caso";
import type { ReactNode } from "react";
import { CASE_TABS } from "@onejur/rules/caso";
import {
  casesWords as t,
  type CaseNeed,
  type CasePaper,
  type CaseTop,
  type SignatureSetup,
} from "../../../../../domains/casos/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { AccountCard } from "./account-card.tsx";
import { CaseNow } from "./case-now.tsx";
import { People, Summary, Timeline } from "./case-record-cards.tsx";
import { CaseTabs } from "./case-tabs.tsx";
import { ClientLink } from "./client-link-card.tsx";
import { CourtCard, FilingCard } from "./court-card.tsx";
import { DocumentsCard } from "./documents-card.tsx";
import { LawsuitsCard } from "./lawsuits-card.tsx";
import { MeetingsCard } from "./meetings-card.tsx";
import { MoneyCard } from "./money-card.tsx";
import { NoticesCard } from "./notices-card.tsx";
import { PapersCard } from "./papers-card.tsx";
import { PiecesCard } from "./pieces-card.tsx";
import { TasksCard } from "./tasks-card.tsx";

/** The tab each card lives in, by the card's id: where a line of the top, the bell or the sheet leads. */
export const CARD_TABS: Record<string, CaseTab> = {
  link: "cliente",
  pessoas: "cliente",
  resumo: "cliente",
  relato: "cliente",
  avisos: "cliente",
  reuniao: "cliente",
  documentos: "documentos",
  papeis: "documentos",
  processos: "acao",
  pecas: "acao",
  protocolo: "acao",
  tarefas: "acao",
  "no-tribunal": "processo",
  encerramento: "processo",
  prazos: "processo",
  audiencias: "processo",
  publicacoes: "processo",
  dinheiro: "dinheiro",
  historico: "historico",
};

const STEP_TAB: Record<CaseStep, CaseTab> = {
  intake: "cliente",
  documents: "documentos",
  signature: "documentos",
  drafting: "acao",
  filing: "acao",
  hearing: "processo",
  judgment: "processo",
  payment: "dinheiro",
  closed: "historico",
};

/** The tab the page opens on: the one asked for, else where the firm is asked something first, else the step's. */
export function firstTab(top: CaseTop, asked: string | null): CaseTab {
  if (asked && (CASE_TABS as readonly string[]).includes(asked)) return asked as CaseTab;
  const marks = top.state?.tab_marks ?? {};
  const marked = CASE_TABS.find((tab) => (marks[tab] ?? 0) > 0);
  if (marked) return marked;
  return top.state ? STEP_TAB[top.state.step] : "cliente";
}

export function CaseBody({
  top,
  claims,
  needs,
  papers,
  setup,
  before,
  aba,
  now,
}: {
  top: CaseTop;
  claims: Claims;
  /** The documents' own read: null when it failed. */
  needs: CaseNeed[] | null;
  papers: CasePaper[] | null;
  setup: SignatureSetup | null;
  before: string | null;
  /** The tab in the address (?aba=). */
  aba: string | null;
  now: number;
}) {
  const marks = top.state?.tab_marks ?? {};
  const panels: Record<CaseTab, ReactNode> = {
    cliente: (
      <>
        <ClientLink top={top} />
        <div className="grid gap-6 lg:grid-cols-2">
          <People top={top} />
          <Summary top={top} />
        </div>
        <AccountCard
          caseId={top.id}
          claims={claims}
          asked={top.state?.lines.some((line) => line.card === "relato") ?? false}
        />
        <NoticesCard caseId={top.id} claims={claims} />
        <MeetingsCard caseId={top.id} claims={claims} />
      </>
    ),
    documentos: (
      <>
        <DocumentsCard caseId={top.id} needs={needs} />
        {papers === null || papers.length > 0 || top.state?.why === "documents_done" ? (
          <PapersCard caseId={top.id} papers={papers} setup={setup} />
        ) : null}
      </>
    ),
    acao: (
      <>
        <LawsuitsCard caseId={top.id} claims={claims} />
        <PiecesCard caseId={top.id} claims={claims} />
        <FilingCard caseId={top.id} claims={claims} />
        <TasksCard caseId={top.id} caseNumber={top.number} claims={claims} />
      </>
    ),
    processo: <CourtCard caseId={top.id} claims={claims} />,
    dinheiro: <MoneyCard caseId={top.id} claims={claims} />,
    historico: <Timeline caseId={top.id} before={before} />,
  };
  return (
    <>
      <CaseNow top={top} now={now} />
      <CaseTabs
        label={t("case.tabs")}
        first={firstTab(top, before ? "historico" : aba)}
        cards={CARD_TABS}
        tabs={CASE_TABS.map((tab) => {
          const count = marks[tab] ?? 0;
          return {
            key: tab,
            label: t(`case.tab.${tab}`),
            marks: count,
            marksLabel: count === 0 ? null : count === 1 ? t("case.tab_waits_one") : t("case.tab_waits", { count }),
            panel: panels[tab],
          };
        })}
      />
      <LiveTopics
        topics={[
          "casos",
          "documentos",
          "conversas",
          "reunioes",
          "financeiro",
          "tarefas",
          "protocolo",
          "processos",
          "prazos",
          "publicacoes",
          "audiencias",
        ]}
      />
    </>
  );
}
