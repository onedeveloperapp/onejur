// The court's channel for machines, the MNI (the owner, 2026-12-15, D53; parity TB-078): its client built here, with
// the credential the court granted the firm, opened by OneJur's browser alone. The court's id and password go in the
// envelope; the firm's e-CNPJ A1 goes as the TLS client certificate. Where the court stands for a firm on its
// simulators, the stand-in court (FakeFilingChannel) takes the filing, each job's numbers after the last one's. And the
// MNI's own check of a filing, so a lawsuit the channel cannot carry is kept back before it is marked as going.
import type { MniCredential } from "@onejur/connectors";
import { FakeFilingChannel } from "@onejur/courts/fake";
import { MniFilingChannel, mniFilingProblems } from "@onejur/courts/providers/mni";
import { mniCertificateFetch } from "@onejur/courts/providers/mni-certificate";
import type { FilingChannel, LawsuitFiling } from "@onejur/courts/types";

/** The court's channel at `endpoint`, with the firm's credential. */
export function mniChannel(endpoint: string, credential: MniCredential): FilingChannel {
  if (credential.kind === "password") {
    return new MniFilingChannel({
      endpoint,
      idManifestante: credential.manifestante,
      senhaManifestante: credential.senha_manifestante,
    });
  }
  return new MniFilingChannel({
    endpoint,
    fetch: mniCertificateFetch({
      pfx: Uint8Array.from(Buffer.from(credential.certificado_pfx, "base64")),
      passphrase: credential.senha_certificado,
    }),
  });
}

/** The stand-in court's numbers: a thousand for each job in this process, never one an earlier job handed. */
let standInSequence = Math.floor(Date.now() / 1000) % 9_000_000;

/** The stand-in court, where the court stands for a firm on its simulators (work/mni.ts, mniTarget). */
export function standInChannel(): FilingChannel {
  standInSequence += 1000;
  return new FakeFilingChannel({ now: () => new Date(), firstSequence: standInSequence });
}

/** What keeps a filing from being one the MNI carries, in plain words that name no person. */
export function mniProblems(filing: LawsuitFiling): string[] {
  return mniFilingProblems(filing);
}
