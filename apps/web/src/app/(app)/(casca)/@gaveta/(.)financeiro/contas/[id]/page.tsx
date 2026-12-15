// One bill in the side panel (FI-026 to FI-028, FI-036): its row or one of its acts, intercepted, opens it over the
// bills' page, on the act the address names.
import { XIcon } from "@phosphor-icons/react/ssr";
import { financeiroWords as t } from "../../../../../../../domains/financeiro/index.ts";
import { Drawer } from "../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../ui/words.ts";
import { BillBody } from "../../../../financeiro/contas/bill-body.tsx";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export default async function BillDrawer({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ acao?: string; pessoa?: string }>;
}) {
  const { id } = await params;
  const { acao, pessoa } = await searchParams;
  return (
    <Drawer
      title={t("contas.bill.title")}
      closeLabel={say("drawer.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
      wide
    >
      {UUID.test(id) ? (
        <BillBody id={id} act={acao ?? ""} search={(pessoa ?? "").trim().slice(0, 80)} />
      ) : (
        <p className="text-text-muted text-sm">{t("error.not_found")}</p>
      )}
    </Drawer>
  );
}
