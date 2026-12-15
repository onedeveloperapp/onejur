// "Nova conta" opened by its own address (FI-023, FI-024): the same body the panel over the bills shows.
import { financeiroWords as t } from "../../../../../../domains/financeiro/index.ts";
import { Card } from "../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { NewBillBody } from "../new-bill-body.tsx";

export const metadata = { title: t("contas.new") };

export default async function NewBillPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  return (
    <>
      <PageHeader title={t("contas.new")} />
      <Card>
        <NewBillBody kind={tipo ?? "pagar"} />
      </Card>
    </>
  );
}
