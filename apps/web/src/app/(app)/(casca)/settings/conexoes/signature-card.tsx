// The client's signature (parity CA-050): the firm's account at ZapSign or D4Sign, where the papers a case issues go
// to be signed; the one in use, and the way to connect one (or change it) for who manages the firm account. Where the
// stand-in is offered (SIGNATURES_SIMULATOR, never in production) for a firm whose simulators the operator keeps on
// (the user, 2026-12-16), the stand-in too. Its own read: when it fails, only this card says so. The setup's step
// "Assinatura" draws the same fields and acts (signature-form.tsx), so the account is connected in one way only.
import { SignatureIcon } from "@phosphor-icons/react/ssr";
import {
  identityWords as t,
  readFirmConnections,
  type FirmConnections,
} from "../../../../../domains/identidade/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { standIn } from "../../../../../infra/stand-in.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { SignatureConnect } from "./signature-form.tsx";
import { signatureWords } from "./signature-words.ts";

/** The account the cases use (the newest connected at a signature platform), and whether the stand-in is offered. */
export function signatureOf(view: FirmConnections): { inUse: string | null; simulator: boolean } {
  const inUse = view.connections.find(
    (c) => c.custody === null && c.status === "connected" && /^signature[.]/u.test(c.provider),
  );
  return { inUse: inUse?.label ?? null, simulator: view.stand_ins && standIn("SIGNATURES_SIMULATOR") };
}

export async function SignatureCard({ claims }: { claims: Claims }) {
  const read = await readFirmConnections(claims).catch(() => null);
  const view = read?.viewer.ok ? read.connections : null;
  if (!view) return <CardFailed title={t("connections.signature_card")} what={t("connections.signature_card")} />;
  const { inUse, simulator } = signatureOf(view);
  return (
    <Card>
      <CardTitle icon={<SignatureIcon size={22} aria-hidden />} hint={t("connections.signature_line")}>
        {t("connections.signature_card")}
      </CardTitle>
      {view.manages ? (
        <SignatureConnect words={signatureWords()} place="conexoes" inUse={inUse} simulator={simulator} />
      ) : (
        <p className="text-text-muted m-0 text-sm">{t("connections.only_managers")}</p>
      )}
    </Card>
  );
}
