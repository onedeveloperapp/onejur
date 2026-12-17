// Dados do escritório (parity ID-021, ID-022, ID-032, ID-033): the firm's name, where it is, its professional e-mail
// and, for a society of lawyers, its registration at the bar, which the power of attorney writes after the name, then
// its logo and colour and its letterhead. Who manages the firm account changes the data in the side panel ("Mudar"),
// the brand and the letterhead in their cards; everyone else reads them. The page follows the database, the logo's
// measure and the letterhead's copy included. Who decides for the firm finds here, in plain sight, "Levar a carteira
// inteira" (parity TR-057, TB-060): the firm's data taken whole, where a decider looks for the firm's own data.
import { BuildingOfficeIcon } from "@phosphor-icons/react/ssr";
import { formatCep, formatCnpj, formatPhoneBr } from "@onejur/fields";
import type { ReactNode } from "react";
import {
  identityRefusal,
  identityRefusals,
  identityWords as t,
  readFirmProfile,
  type FirmProfile,
} from "../../../../../domains/identidade/index.ts";
import { PortfolioExport } from "../../../../../domains/trabalho/client.ts";
import { portfolioWords } from "../../../../../domains/trabalho/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { SAVED } from "../saved-ids.ts";
import { SavedNote } from "../saved-note.tsx";
import { BrandCard } from "./brand-card.tsx";
import { brandData, brandWords } from "./brand-words.ts";
import { LetterheadCard } from "./letterhead-card.tsx";
import { letterheadData, letterheadWords } from "./letterhead-words.ts";
import { OfficeRead } from "./office-read.tsx";
import { officeRead, officeReadWords } from "./office-words.ts";
import { beginPortfolioAction } from "./portfolio-actions.ts";
import { TestDataCard } from "./test-data-card.tsx";

export const metadata = { title: t("settings.firm") };

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-text-muted text-sm">{label}</dt>
      <dd className="text-text-primary">{children}</dd>
    </div>
  );
}

/** The address as the power of attorney writes it, in two lines; null when the firm gave none. */
function addressLines(firm: FirmProfile): [string, string] | null {
  if (!firm.postal_code || !firm.street || !firm.city || !firm.uf) return null;
  const first = [firm.street, firm.number, firm.complement].filter(Boolean).join(", ");
  const second = [firm.district, `${firm.city}/${firm.uf}`, `CEP ${formatCep(firm.postal_code)}`]
    .filter(Boolean)
    .join(" · ");
  return [first, second];
}

/** A test firm's card "Dados de teste" (parity ID-046), with what a test would erase counted by topic. */
function TestData({ decides, counts }: { decides: boolean; counts: Record<string, number | string> }) {
  const topics = Object.entries(counts).filter(([, n]) => Number(n) > 0);
  const total = topics.reduce((sum, [, n]) => sum + Number(n), 0);
  const topicWords = topics
    .map(([topic]) => t(`test_data.topic.${topic}` as Parameters<typeof t>[0]) ?? topic)
    .join(" · ");
  return (
    <TestDataCard
      decides={decides}
      total={total}
      words={{
        title: t("test_data.title"),
        hint: t("test_data.hint"),
        counted: total > 0 ? t("test_data.counted", { count: total, topics: topicWords }) : null,
        nothing: t("test_data.nothing"),
        keeps: t("test_data.keeps"),
        only: t("test_data.only"),
        erase: t("test_data.erase"),
        dialogTitle: t("test_data.dialog_title"),
        dialogLine: t("test_data.dialog_line"),
        word: t("test_data.word"),
        wordHint: t("test_data.word_hint"),
        back: t("settings.back"),
        erasing: t("test_data.erasing"),
        erased: t("test_data.erased", { count: "{count}" }),
        failed: identityRefusal("failed"),
        errors: identityRefusals(["not_allowed", "in_visit", "not_test_firm", "word_invalid", "factor_due"]),
      }}
    />
  );
}

export default async function FirmPage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readFirmProfile(claims).catch(() => null);
  const firm = read?.viewer.ok ? read.firm : null;
  const brand = read?.viewer.ok ? read.brand : null;
  const letterhead = read?.viewer.ok ? read.letterhead : null;
  const testData = read?.viewer.ok ? read.testData : null;
  const header = (
    <PageHeader
      title={t("settings.firm")}
      hint={t("firm.hint")}
      aside={firm?.can_edit ? <ButtonLink href="/settings/escritorio/mudar">{t("firm.change")}</ButtonLink> : undefined}
    />
  );
  if (!firm) {
    return (
      <>
        {header}
        <CardFailed title={t("firm.card")} what={t("firm.what")} />
      </>
    );
  }
  const address = addressLines(firm);
  const readData = officeRead(firm);
  return (
    <>
      {header}
      <Card>
        <CardTitle icon={<BuildingOfficeIcon size={22} aria-hidden />}>{t("firm.card")}</CardTitle>
        <SavedNote id={SAVED.office} text={t("firm.saved")} />
        {address ? null : (
          // What the missing address costs, with the way to give it right where it is said (the "Mudar" of the page's
          // head is far from here on a phone).
          <div className="bg-warning-tint flex flex-wrap items-center justify-between gap-3 rounded-md px-3.5 py-3">
            <p className="text-text-primary text-sm">{t("firm.no_address")}</p>
            {firm.can_edit ? (
              <ButtonLink href="/settings/escritorio/mudar" variant="outline" size="sm">
                {t("firm.give_address")}
              </ButtonLink>
            ) : null}
          </div>
        )}
        {readData.length > 0 && firm.can_edit ? (
          <OfficeRead
            words={{
              line: t(firm.read_source === "letterhead" ? "firm.read_line_letterhead" : "firm.read_line", {
                data: officeReadWords(readData),
              }),
              right: t("firm.read_right"),
              confirming: t("settings.saving"),
              change: t("firm.change"),
              failed: identityRefusal("failed"),
              errors: identityRefusals(["not_allowed", "in_visit"]),
            }}
          />
        ) : null}
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label={t("firm.name")}>{firm.name}</Fact>
          {address ? (
            <Fact label={t("firm.address")}>
              {address[0]}
              <br />
              {address[1]}
            </Fact>
          ) : null}
          {firm.email ? <Fact label={t("firm.email")}>{firm.email}</Fact> : null}
          {firm.phone ? <Fact label={t("firm.phone")}>{formatPhoneBr(firm.phone)}</Fact> : null}
          {firm.society_uf && firm.society_number ? (
            <Fact label={t("firm.society")}>
              {t("firm.society_value", { uf: firm.society_uf, number: firm.society_number })}
            </Fact>
          ) : null}
          {firm.cnpj ? <Fact label={t("firm.cnpj")}>{formatCnpj(firm.cnpj)}</Fact> : null}
        </dl>
        {firm.can_edit ? null : <p className="text-text-muted text-sm">{t("firm.only_managers")}</p>}
      </Card>
      {brand ? (
        <BrandCard data={brandData(brand)} words={brandWords()} firmName={firm.name} />
      ) : (
        <CardFailed title={t("brand.title")} what={t("brand.what")} />
      )}
      {letterhead ? (
        <LetterheadCard data={letterheadData(letterhead, brand)} words={letterheadWords()} />
      ) : (
        <CardFailed title={t("letterhead.title")} what={t("letterhead.what")} />
      )}
      {/* Who decides for the firm (test_data_view says it, private.decides) takes the whole portfolio; the database
          checks it again, with the second factor and the day's limit. */}
      {testData?.decides ? (
        <PortfolioExport firm={firm.name} words={portfolioWords()} begin={beginPortfolioAction} />
      ) : null}
      {testData?.is_test ? <TestData decides={testData.decides} counts={testData.counts} /> : null}
      <LiveTopics topics={["configuracao", "documentos", "casos"]} />
    </>
  );
}
