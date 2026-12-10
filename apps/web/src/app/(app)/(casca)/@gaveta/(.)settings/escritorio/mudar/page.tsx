// The firm's data in the side panel (parity ID-021, ID-022): "Mudar" on /settings/escritorio, intercepted, opens the
// form over the page; once saved the panel closes onto the page, which shows the new data.
import { XIcon } from "@phosphor-icons/react/ssr";
import { Suspense } from "react";
import { identityWords as t } from "../../../../../../../domains/identidade/index.ts";
import { Drawer } from "../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../ui/words.ts";
import { OfficeBody, OfficeSkeleton } from "../../../../settings/escritorio/office-parts.tsx";

export default function ChangeOfficeDrawer() {
  return (
    <Drawer title={t("firm.change_title")} closeLabel={say("drawer.close")} closeIcon={<XIcon size={20} aria-hidden />}>
      <Suspense fallback={<OfficeSkeleton />}>
        <OfficeBody inPanel />
      </Suspense>
    </Drawer>
  );
}
