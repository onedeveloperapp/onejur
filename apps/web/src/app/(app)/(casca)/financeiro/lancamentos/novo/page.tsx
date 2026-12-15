// "Novo lançamento" opened by its own address (FI-007): the same body the panel over the books' pages shows.
import { financeiroWords as t } from "../../../../../../domains/financeiro/index.ts";
import { Card } from "../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { EntryBody } from "./entry-body.tsx";

export const metadata = { title: t("entry.title") };

export default async function NewEntryPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  return (
    <>
      <PageHeader title={t("entry.title")} />
      <Card>
        <EntryBody kind={tipo ?? "receita"} />
      </Card>
    </>
  );
}
