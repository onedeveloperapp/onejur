// A person of the Time in the side panel (parity TR-062, TR-063): their name on the Time, intercepted, opens the bond
// and the exit over the Time; closing goes back to it, already read again.
import { XIcon } from "@phosphor-icons/react/ssr";
import { Suspense } from "react";
import { t } from "../../../../../../../domains/equipe/index.ts";
import { Drawer } from "../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../ui/words.ts";
import { PanelSkeleton, PersonBody } from "../../../../equipe/pessoas-parts.tsx";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export default async function PersonDrawer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Drawer title={t("pessoas.tab.time")} closeLabel={say("drawer.close")} closeIcon={<XIcon size={20} aria-hidden />}>
      <Suspense fallback={<PanelSkeleton />}>
        {UUID.test(id) ? (
          <PersonBody id={id} />
        ) : (
          <p className="text-text-secondary-dark">{t("time.person_not_found")}</p>
        )}
      </Suspense>
    </Drawer>
  );
}
