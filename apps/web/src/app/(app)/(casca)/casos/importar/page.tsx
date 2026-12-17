// The import of a portfolio (parity CA-086 to CA-091; docs/PLANO.md F3, pronto 5): the firm's lawsuits from the system
// it used before become cases. One read gives who may bring one, the limits, the courts, the areas and the latest
// batches; the spreadsheet is read in the browser by the island, which sends only the lines the person confirmed. Its
// second part brings the open deadlines of that system (TB-044), with a read of its own.
import {
  casesDeadlinesImportWords,
  casesImportWords,
  casesWords as t,
  readDeadlineImport,
  readDjenLawsuits,
  readImport,
} from "../../../../../domains/casos/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { buttonClass, ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { managesFirm, NoAreaLine } from "../no-area.tsx";
import { DeadlinesImport } from "./deadlines-import.tsx";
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
  // The lawsuits the DJEN already shows that no case has (TB-033): read only by who works the firm's lawsuits. The
  // previous system's open deadlines are brought by who brings the portfolio.
  const [djen, deadlines] = await Promise.all([
    readDjenLawsuits(claims).catch(() => null),
    read.view.can ? readDeadlineImport(claims).catch(() => null) : null,
  ]);
  // A read that failed says so (TR-031); who does not work the firm's lawsuits is given nothing to read, and reads nothing.
  const djenFailed = djen === null || !djen.viewer.ok;
  const seen = djen?.viewer.ok ? djen.seen : null;
  return (
    <>
      {header}
      {seen && seen.count > 0 ? (
        <Card>
          <CardTitle hint={t("import.djen.hint")}>{t("import.djen.title")}</CardTitle>
          <p className="text-text-primary m-0 text-sm">
            {seen.count === 1 ? t("import.djen.count_one") : t("import.djen.count", { count: seen.count })}
          </p>
          <span>
            <a className={buttonClass("outline", "sm")} href="/api/importar/djen" download>
              {t("import.djen.download")}
            </a>
          </span>
        </Card>
      ) : djenFailed ? (
        <CardFailed what={t("import.djen.title")} />
      ) : null}
      <ImportFlow
        view={read.view}
        words={casesImportWords()}
        noArea={
          <div className="flex flex-col gap-1.5">
            <strong className="text-text-primary text-sm">{t("areas.none_title")}</strong>
            <NoAreaLine manages={managesFirm(read.viewer.role)} />
          </div>
        }
      />
      {!read.view.can ? null : deadlines?.viewer.ok && deadlines.view ? (
        deadlines.view.can ? (
          <DeadlinesImport view={deadlines.view} words={casesDeadlinesImportWords()} />
        ) : null
      ) : (
        <CardFailed what={t("deadlines_import.part")} />
      )}
      <LiveTopics topics={["casos", "prazos"]} />
    </>
  );
}
