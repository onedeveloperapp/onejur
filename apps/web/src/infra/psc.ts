// The PSC of a lawyer's cloud signature (docs/PLANO.md F6; parity TB-074, TB-076): the client of the ITI's norm,
// configured by the platform's row of the PSC and its credentials (PSC_<SLUG>_CLIENT_ID and PSC_<SLUG>_CLIENT_SECRET),
// for a firm on the real vendors, in production and outside it (the user, 2026-12-16). For a firm on its simulators,
// the stand-in (PSC_FAKE=1), which plays the PSC on both sides: the app that authorizes and the worker that signs share
// it through a secret both hold, so a token the app took is signed by the worker; none where it is not offered.
// Production never takes the stand-in.
import { createHash } from "node:crypto";
import { FakePsc } from "@onejur/psc/fake";
import { ItiPscProvider } from "@onejur/psc/providers/iti";
import type { PscProvider } from "@onejur/psc/types";
import { firmStandIn, onStandIns } from "./stand-in.ts";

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

/**
 * The PSC a row names, with the credentials OneJur has there, for a firm whose switch is `simulated`; null where none
 * can be used here.
 */
export async function pscProvider(
  row: PscRow,
  simulated: boolean,
): Promise<{ provider: PscProvider; clientId: string; clientSecret: string } | null> {
  if (firmStandIn("PSC_FAKE", simulated)) {
    shared.__onejurFakePsc ??= FakePsc.create({
      name: row.provider,
      consentAtOnce: true,
      lenient: true,
      secret: fakeSecret(),
    });
    return { provider: await shared.__onejurFakePsc, clientId: "onejur", clientSecret: "simulador" };
  }
  if (onStandIns(simulated)) return null;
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
