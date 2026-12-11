// "Abrir um caso à mão" in the side panel (parity CA-001; the product rule "every registration opens in a panel at the
// side"): the link on /casos, intercepted, opens it over the list; opening the case goes to it.
import { XIcon } from "@phosphor-icons/react/ssr";
import { Suspense } from "react";
import { casesWords as t } from "../../../../../../domains/casos/index.ts";
import { Drawer } from "../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../ui/words.ts";
import { OpenBody, OpenSkeleton } from "../../../casos/open-parts.tsx";

export default function OpenCaseDrawer() {
  return (
    <Drawer title={t("open.title")} closeLabel={say("drawer.close")} closeIcon={<XIcon size={20} aria-hidden />}>
      <Suspense fallback={<OpenSkeleton />}>
        <OpenBody />
      </Suspense>
    </Drawer>
  );
}
