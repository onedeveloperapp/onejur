// The admission in the side panel (parity TR-061; the product rule "every registration opens in a panel at the side"):
// "Admitir pessoa" on /equipe, intercepted, opens it over the Time; closing goes back to the Time, which the admission
// already read again.
import { XIcon } from "@phosphor-icons/react/ssr";
import { Suspense } from "react";
import { t } from "../../../../../../domains/equipe/index.ts";
import { Drawer } from "../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../ui/words.ts";
import { AdmitBody, PanelSkeleton } from "../../../equipe/pessoas-parts.tsx";

export default function AdmitDrawer() {
  return (
    <Drawer title={t("time.admit_title")} closeLabel={say("drawer.close")} closeIcon={<XIcon size={20} aria-hidden />}>
      <Suspense fallback={<PanelSkeleton />}>
        <AdmitBody />
      </Suspense>
    </Drawer>
  );
}
