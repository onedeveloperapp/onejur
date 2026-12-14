// The PSC of a lawyer's cloud signature (docs/PLANO.md F6; parity TB-074, TB-076): the client of the ITI's norm in
// production, configured by the platform's row of the PSC and its credentials (PSC_<SLUG>_CLIENT_ID and
// PSC_<SLUG>_CLIENT_SECRET); outside production, the stand-in (PSC_FAKE=1), which plays the PSC on both sides: the app
// that authorizes and the worker that signs share it through a secret both hold, so a token the app took is signed by
// the worker. Production never takes the stand-in.
import { createHash } from "node:crypto";
import { FakePsc } from "@onejur/psc/fake";
import { ItiPscProvider } from "@onejur/psc/providers/iti";
import type { PscProvider } from "@onejur/psc/types";
import { isProduction, standIn } from "./stand-in.ts";

export interface PscRow {
  provider: string;
  base_url: string;
  hash_encoding: "hex" | "base64";
  token_body: "json" | "form";
}

const shared = globalThis as typeof globalThis & { __onejurFakePsc?: Promise<FakePsc> };

/** The stand-in's secret: its own, or one drawn from the vault's keys, which the app and the worker share. */
function fakeSecret(): string {
  const own = process.env.PSC_FAKE_SECRET?.trim();
  if (own) return own;
  return createHash("sha256")
    .update(`psc-fake:${process.env.VAULT_KEYS ?? ""}`)
    .digest("hex");
}

/** The PSC a row names, with the credentials OneJur has there; null where none can be used here. */
export async function pscProvider(
  row: PscRow,
): Promise<{ provider: PscProvider; clientId: string; clientSecret: string } | null> {
  if (!isProduction() && standIn("PSC_FAKE")) {
    shared.__onejurFakePsc ??= FakePsc.create({
      name: row.provider,
      consentAtOnce: true,
      lenient: true,
      secret: fakeSecret(),
    });
    return { provider: await shared.__onejurFakePsc, clientId: "onejur", clientSecret: "simulador" };
  }
  if (!isProduction()) return null;
  const key = row.provider.toUpperCase();
  const clientId = process.env[`PSC_${key}_CLIENT_ID`]?.trim();
  const clientSecret = process.env[`PSC_${key}_CLIENT_SECRET`]?.trim();
  if (!clientId || !clientSecret) return null;
  return {
    provider: new ItiPscProvider({
      name: row.provider,
      baseUrl: row.base_url,
      hashEncoding: row.hash_encoding,
      tokenBody: row.token_body,
    }),
    clientId,
    clientSecret,
  };
}
