// "Trazer contas antigas" in the side panel (FI-031): opened over the bills' page.
import { XIcon } from "@phosphor-icons/react/ssr";
import { financeiroWords as t } from "../../../../../../../domains/financeiro/index.ts";
import { Drawer } from "../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../ui/words.ts";
import { ImportBody } from "../../../../financeiro/contas/import-body.tsx";

export default function ImportBillsDrawer() {
  return (
    <Drawer
      title={t("contas.import")}
      closeLabel={say("drawer.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
      wide
    >
      <ImportBody />
    </Drawer>
  );
}
