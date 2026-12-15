// "Nova conta" in the side panel (FI-023, FI-024): the link of the bills' page or of "Adicionar", intercepted, opens it
// over the page; saved, the list opens on the bill's view and says so.
import { XIcon } from "@phosphor-icons/react/ssr";
import { financeiroWords as t } from "../../../../../../../domains/financeiro/index.ts";
import { Drawer } from "../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../ui/words.ts";
import { NewBillBody } from "../../../../financeiro/contas/new-bill-body.tsx";

export default async function NewBillDrawer({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  return (
    <Drawer title={t("contas.new")} closeLabel={say("drawer.close")} closeIcon={<XIcon size={20} aria-hidden />} wide>
      <NewBillBody kind={tipo ?? "pagar"} />
    </Drawer>
  );
}
