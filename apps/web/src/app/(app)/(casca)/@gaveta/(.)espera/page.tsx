// The drawer of what waits (docs/PLANO.md F0: "o cabeçalho com o sino e a gaveta do que espera"): the bell's link to
// /espera, intercepted from any page of the logged area, opens this over the page the person is on, and its list is
// read only now. The address opened by itself shows the page.
import { XIcon } from "@phosphor-icons/react/ssr";
import { Suspense } from "react";
import { Drawer } from "../../../../../ui/drawer.tsx";
import { say } from "../../../../../ui/words.ts";
import { WaitingBody, WaitingSkeleton } from "../../espera/waiting-body.tsx";

export default function WaitingDrawer() {
  return (
    <Drawer title={say("waiting.title")} closeLabel={say("drawer.close")} closeIcon={<XIcon size={20} aria-hidden />}>
      <Suspense fallback={<WaitingSkeleton />}>
        <WaitingBody />
      </Suspense>
    </Drawer>
  );
}
