// Who pays, in the side panel (parity ID-055): "Mudar" on /settings/plano, intercepted, opens the form over the page;
// once saved the panel closes onto the page, which shows the new data.
import { XIcon } from "@phosphor-icons/react/ssr";
import { Suspense } from "react";
import { billingWords as t } from "../../../../../../../domains/escritorio/index.ts";
import { Drawer } from "../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../ui/words.ts";
import { PayerBody, PayerSkeleton } from "../../../../settings/plano/payer-parts.tsx";

export default function PayerDrawer() {
  return (
    <Drawer
      title={t("payer.change_title")}
      closeLabel={say("drawer.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
    >
      <Suspense fallback={<PayerSkeleton />}>
        <PayerBody inPanel />
      </Suspense>
    </Drawer>
  );
}
