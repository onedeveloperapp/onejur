// "Decidir" in the side panel (FI-018, FI-022): the link of a line that waits, intercepted, opens it over the
// conciliation; what was decided is said in the panel.
import { XIcon } from "@phosphor-icons/react/ssr";
import { financeiroWords as t } from "../../../../../../../../domains/financeiro/index.ts";
import { Drawer } from "../../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../../ui/words.ts";
import { DecideBody } from "../../../../../financeiro/conciliacao/linha/[id]/decide-body.tsx";

export default async function DecideLineDrawer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Drawer
      title={t("extrato.decide_form.title")}
      closeLabel={say("drawer.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
      wide
    >
      <DecideBody id={id} />
    </Drawer>
  );
}
