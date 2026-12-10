// The invitation in the side panel (parity ID-017; the product rule "every registration opens in a panel at the
// side"): "Convidar" on /equipe, intercepted, opens it over the team, read only now; closing goes back to the team,
// which the invitation already read again.
import { XIcon } from "@phosphor-icons/react/ssr";
import { Suspense } from "react";
import { identityWords as t } from "../../../../../../domains/identidade/index.ts";
import { Drawer } from "../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../ui/words.ts";
import { InviteBody, InviteSkeleton } from "../../../equipe/team-parts.tsx";

export default function InviteDrawer() {
  return (
    <Drawer title={t("team.invite_title")} closeLabel={say("drawer.close")} closeIcon={<XIcon size={20} aria-hidden />}>
      <Suspense fallback={<InviteSkeleton />}>
        <InviteBody />
      </Suspense>
    </Drawer>
  );
}
