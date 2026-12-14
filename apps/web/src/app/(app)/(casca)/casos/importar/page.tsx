// The import of a portfolio (parity CA-086 to CA-091; docs/PLANO.md F3, pronto 5): the firm's lawsuits from the system
// it used before become cases. One read gives who may bring one, the limits, the courts, the areas and the latest
// batches; the spreadsheet is read in the browser by the island, which sends only the lines the person confirmed.
import { casesImportWords, casesWords as t, readDjenLawsuits, readImport } from "../../../../../domains/casos/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { buttonClass, ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { ImportFlow } from "./import-flow.tsx";

export const metadata = { title: t("import.title") };

export default async function ImportPage() {
  const header = (
    <PageHeader
      title={t("import.title")}
      hint={t("import.hint")}
      aside={
        <ButtonLink href="/casos" variant="text" size="sm">
          {t("cases.title")}
        </ButtonLink>
      }
    />
  );
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readImport(claims).catch(() => null);
  if (!read || !read.viewer.ok || !read.view) {
    return (
      <>
        {header}
        <CardFailed what={t("import.what")} />
      </>
    );
  }
  // The lawsuits the DJEN already shows that no case has (TB-033): read only by who works the firm's lawsuits.
  const djen = await readDjenLawsuits(claims).catch(() => null);
  const seen = djen?.viewer.ok ? djen.seen : null;
  return (
    <>
      {header}
      {seen && seen.count > 0 ? (
        <Card>
          <CardTitle hint={t("import.djen.hint")}>{t("import.djen.title")}</CardTitle>
          <p className="text-text-primary m-0 text-sm">{t("import.djen.count", { count: seen.count })}</p>
          <span>
            <a className={buttonClass("outline", "sm")} href="/api/importar/djen" download>
              {t("import.djen.download")}
            </a>
          </span>
        </Card>
      ) : null}
      <ImportFlow view={read.view} words={casesImportWords()} />
      <LiveTopics topics={["casos"]} />
    </>
  );
}
