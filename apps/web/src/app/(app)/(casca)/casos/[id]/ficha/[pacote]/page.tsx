// The filing sheet of a package ready to file, the third way (parity TB-080; the owner of ONE, 2026-11-20): who files
// by hand follows the court's screen step by step, each value read from the case and ready to copy, with their own
// login there; then keeps the receipt on the case's court card. A value the case lacks is said missing, never filled.
// Its own read: when it fails, the page says so in a card, never as an empty sheet.
import { ArrowLeftIcon, FileXIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  filingFilesOf,
  filingGuideOf,
  lackOf,
  missingRows,
  readPackageSheet,
  tribunaisHas as has,
  tribunaisWords as t,
  type GuideStep,
  type SheetRow,
  type SheetWords,
} from "../../../../../../../domains/tribunais/index.ts";
import { currentClaims } from "../../../../../../../infra/session.ts";
import { ButtonLink } from "../../../../../../../ui/button.tsx";
import { Card } from "../../../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../../../../ui/empty-state.tsx";
import { Notice } from "../../../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../../../ui/page-header.tsx";
import { dayOf, renderedNow } from "../../../../../../../ui/time.ts";
import { SheetGuide, type ShownStep } from "./sheet-guide.tsx";

export const metadata = { title: t("sheet.title") };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

const said = (words: SheetWords): string => t(words.key, words.values);

const LACK = { email: "sheet.lack_email", mobile: "sheet.lack_mobile", both: "sheet.lack_both" } as const;
const MISSING = { email: "sheet.missing_email", mobile: "sheet.missing_mobile" } as const;

function shownRow(row: SheetRow) {
  return {
    id: row.id,
    label: said(row.label),
    shown: row.shown === null ? null : typeof row.shown === "string" ? row.shown : said(row.shown),
    copy: row.copy,
    note: row.note ? said(row.note) : null,
    missing: Boolean(row.missing),
  };
}

function shownStep(step: GuideStep): ShownStep {
  const lack = lackOf(step);
  return {
    id: step.id,
    title: said(step.title),
    hint: said(step.hint),
    lack: lack ? t(LACK[lack]) : null,
    groups: step.groups.map((group) => ({
      id: group.id,
      title: group.title ? said(group.title) : null,
      rows: group.rows.map(shownRow),
    })),
  };
}

export default async function FilingSheetPage({ params }: { params: Promise<{ id: string; pacote: string }> }) {
  const { id, pacote } = await params;
  if (!UUID.test(id) || !UUID.test(pacote)) notFound();
  const back = (
    <Link
      href={`/casos/${id}#protocolo`}
      className="text-text-secondary-dark inline-flex items-center gap-1.5 text-sm no-underline"
    >
      <ArrowLeftIcon size={16} aria-hidden />
      {t("sheet.back")}
    </Link>
  );
  const header = <PageHeader title={t("sheet.title")} hint={t("sheet.hint")} />;
  const claims = await currentClaims();
  if (!claims) return null;
  // A read that failed is undefined; null is a package no longer ready to file (or another firm's).
  const sheet = await readPackageSheet(claims, pacote).catch(() => undefined);
  if (sheet === undefined) {
    return (
      <>
        {back}
        {header}
        <CardFailed what={t("sheet.what")} />
      </>
    );
  }
  if (sheet && sheet.caseId && sheet.caseId !== id) notFound();
  if (!sheet) {
    return (
      <>
        {back}
        {header}
        <Card>
          <EmptyState
            icon={<FileXIcon size={28} />}
            title={t("sheet.gone_title")}
            line={t("sheet.gone_line")}
            action={
              <ButtonLink href={`/casos/${id}#protocolo`} variant="outline" size="sm">
                {t("sheet.back")}
              </ButtonLink>
            }
          />
        </Card>
      </>
    );
  }
  const steps = filingGuideOf(sheet, { files: filingFilesOf(sheet), today: dayOf(renderedNow()) });
  const systemKey = `filing.system.${sheet.system}`;
  const system = sheet.screen?.name ?? (has(systemKey) ? t(systemKey) : t("filing.system.outro"));
  const lacks = missingRows(steps);
  const items = new Intl.ListFormat("pt-BR", { type: "conjunction" }).format(
    lacks.map((lack) => t(MISSING[lack.field], { name: lack.whose })),
  );
  return (
    <>
      {back}
      {header}
      <p className="text-text-secondary-dark text-sm">{t("sheet.lawsuit", { court: sheet.court, system })}</p>
      <Notice tone="info">{t("sheet.may_err")}</Notice>
      {lacks.length > 0 ? (
        <Notice tone="warning">
          {t(lacks.length === 1 ? "sheet.missing_one" : "sheet.missing_many", { items, system })}
        </Notice>
      ) : null}
      <SheetGuide
        steps={steps.map(shownStep)}
        receiptHref={`/casos/${id}#protocolo`}
        words={{
          steps: t("sheet.steps"),
          stepOf: t("sheet.step_of", { number: "{number}", count: "{count}" }),
          next: t("sheet.next"),
          previous: t("sheet.previous"),
          copy: t("sheet.copy"),
          copyLabel: t("sheet.copy_label", { label: "{label}" }),
          copied: t("sheet.copied"),
          missing: t("sheet.missing"),
          keepReceipt: t("sheet.keep_receipt"),
        }}
      />
    </>
  );
}
