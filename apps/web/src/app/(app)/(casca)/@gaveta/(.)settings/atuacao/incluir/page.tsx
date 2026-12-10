// The registration at the bar in the side panel (parity ID-020; the product rule "every registration opens in a panel
// at the side"): "Incluir inscrição" on /settings/atuacao, intercepted, opens it over the list; once it is added the
// panel closes onto the list, which shows it.
import { XIcon } from "@phosphor-icons/react/ssr";
import { Suspense } from "react";
import { identityWords as t } from "../../../../../../../domains/identidade/index.ts";
import { Drawer } from "../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../ui/words.ts";
import { AddRegistrationBody, AddRegistrationSkeleton } from "../../../../settings/atuacao/practice-parts.tsx";

export default function AddRegistrationDrawer() {
  return (
    <Drawer
      title={t("practice.add_title")}
      closeLabel={say("drawer.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
    >
      <Suspense fallback={<AddRegistrationSkeleton />}>
        <AddRegistrationBody inPanel />
      </Suspense>
    </Drawer>
  );
}
