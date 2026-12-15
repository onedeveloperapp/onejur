// "Trazer contas antigas" opened by its own address (FI-031): the same body the panel over the bills shows.
import { financeiroWords as t } from "../../../../../../domains/financeiro/index.ts";
import { Card } from "../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { ImportBody } from "../import-body.tsx";

export const metadata = { title: t("contas.import") };

export default function ImportBillsPage() {
  return (
    <>
      <PageHeader title={t("contas.import")} hint={t("contas.import.hint")} />
      <Card>
        <ImportBody />
      </Card>
    </>
  );
}
