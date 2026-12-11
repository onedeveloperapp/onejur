// One decision of "O que o OneJur decide" in the side panel (parity IA-019): "Mudar" on /settings/autonomia,
// intercepted, opens the choice over the page; once saved the panel closes onto the page, which shows the new choice.
import { XIcon } from "@phosphor-icons/react/ssr";
import { Suspense } from "react";
import { iaWords as t } from "../../../../../../../domains/ia/index.ts";
import { Drawer } from "../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../ui/words.ts";
import { ChoiceBody, ChoiceSkeleton } from "../../../../settings/autonomia/autonomy-parts.tsx";

export default async function ChangeDecisionDrawer({ params }: { params: Promise<{ decisao: string }> }) {
  const { decisao } = await params;
  return (
    <Drawer
      title={t("autonomy.change_title")}
      closeLabel={say("drawer.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
    >
      <Suspense fallback={<ChoiceSkeleton />}>
        <ChoiceBody decision={decisao} inPanel />
      </Suspense>
    </Drawer>
  );
}
