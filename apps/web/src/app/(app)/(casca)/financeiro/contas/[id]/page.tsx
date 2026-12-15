// One bill opened by its own address (FI-026 to FI-028, FI-036): the same body the panel over the bills shows.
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
  searchParams: Promise<{ acao?: string; pessoa?: string }>;
}) {
  const { id } = await params;
  const { acao, pessoa } = await searchParams;
  return (
    <>
      <PageHeader title={t("contas.bill.title")} />
      <Card>
        {UUID.test(id) ? (
          <BillBody id={id} act={acao ?? ""} search={(pessoa ?? "").trim().slice(0, 80)} />
        ) : (
          <p className="text-text-muted text-sm">{t("error.not_found")}</p>
        )}
      </Card>
    </>
  );
}
