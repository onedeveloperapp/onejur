// One bill opened by its own address (FI-026 to FI-028, FI-036): the same body the panel over the bills shows, titled
// by the bill's name and value.
import { financeiroWords as t } from "../../../../../../domains/financeiro/index.ts";
import { Card } from "../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { BillBody } from "../bill-body.tsx";

export const metadata = { title: t("contas.bill.title") };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export default async function BillPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ acao?: string }>;
}) {
  const { id } = await params;
  const { acao } = await searchParams;
  if (UUID.test(id)) return <BillBody id={id} act={acao ?? ""} frame="page" />;
  return (
    <>
      <PageHeader title={t("contas.bill.title")} />
      <Card>
        <p className="text-text-muted text-sm">{t("error.not_found")}</p>
      </Card>
    </>
  );
}
