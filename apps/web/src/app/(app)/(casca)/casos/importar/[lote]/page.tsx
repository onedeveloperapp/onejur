// The lines of one batch of the import that did not go as they were (parity CA-088): refused with why, found already
// in the firm (with its case), or kept by the undo because someone touched the case; the first 200, each with its line
// of the spreadsheet and its number, to correct in the spreadsheet and bring again.
import { formatCnj } from "@onejur/rules/cnj";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  casesHas as has,
  casesWords as t,
  readImportLines,
  type ImportLine,
} from "../../../../../../domains/casos/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";
import { ButtonLink } from "../../../../../../ui/button.tsx";
import { Card } from "../../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { ListChecksIcon } from "@phosphor-icons/react/ssr";

export const metadata = { title: t("import.lines_page_title") };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

function said(line: ImportLine): string {
  if (line.outcome === "exists") return t("import.outcome.exists", { number: line.case_number ?? "" });
  if (line.outcome === "kept") return t("import.outcome.kept", { number: line.case_number ?? "" });
  const key = `import.code.${line.code ?? "other"}`;
  return has(key) ? t(key) : t("import.code.other");
}

export default async function ImportLinesPage({ params }: { params: Promise<{ lote: string }> }) {
  const { lote } = await params;
  if (!UUID.test(lote)) notFound();
  const header = (
    <PageHeader
      title={t("import.lines_page_title")}
      hint={t("import.lines_page_line")}
      aside={
        <ButtonLink href="/casos/importar" variant="text" size="sm">
          {t("import.back")}
        </ButtonLink>
      }
    />
  );
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readImportLines(claims, lote).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("import.what")} />
      </>
    );
  }
  return (
    <>
      {header}
      <Card className="p-0">
        {read.lines.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={<ListChecksIcon size={28} />} title={t("import.lines_empty")} />
          </div>
        ) : (
          <ul className="divide-grey-100 flex flex-col divide-y">
            {read.lines.map((line) => (
              <li key={line.line} className="flex flex-col gap-0.5 px-5 py-3 sm:flex-row sm:items-baseline sm:gap-4">
                <span className="text-text-primary-dark w-24 shrink-0 font-semibold">
                  {t("import.line", { line: line.line })}
                </span>
                <span className="w-60 shrink-0 tabular-nums">
                  {formatCnj(line.cnj) ?? (line.cnj || t("import.unknown_number"))}
                </span>
                <span className="text-text-muted text-sm">
                  {line.case_id ? (
                    <Link href={`/casos/${line.case_id}`} className="text-primary">
                      {said(line)}
                    </Link>
                  ) : (
                    said(line)
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
