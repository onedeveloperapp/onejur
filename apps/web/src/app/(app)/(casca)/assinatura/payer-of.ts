// Who pays, as the checkout and the panel of "Plano e pagamentos" open it (parity ID-055; the skill: what the product
// already knows is compared, never asked): the last billing profile, else what the firm already gave OneJur (its name,
// CNPJ, e-mail, CEP, number and phone), so nobody types the firm's data a second time. A plain module, read by both.
import type { BillingView } from "../../../../domains/escritorio/index.ts";
import { readFirmProfile } from "../../../../domains/identidade/index.ts";
import type { currentClaims } from "../../../../infra/session.ts";
import type { PayerValues } from "./checkout-form.tsx";

type Claims = NonNullable<Awaited<ReturnType<typeof currentClaims>>>;

export async function payerOf(
  billing: BillingView,
  claims: Claims,
): Promise<{ values: PayerValues; fromFirm: boolean }> {
  const profile = billing.profile;
  if (profile) {
    return {
      values: {
        name: profile.name,
        document: profile.document,
        email: profile.email,
        postalCode: profile.postal_code ?? "",
        addressNumber: profile.address_number ?? "",
        phone: profile.phone ?? "",
      },
      fromFirm: false,
    };
  }
  const firm = await readFirmProfile(claims)
    .then((read) => read.firm)
    .catch(() => null);
  return {
    values: {
      name: firm?.name ?? "",
      document: firm?.cnpj ?? "",
      email: firm?.email ?? (typeof claims.email === "string" ? claims.email : ""),
      postalCode: firm?.postal_code ?? "",
      addressNumber: firm?.number ?? "",
      phone: firm?.phone ?? "",
    },
    fromFirm: firm !== null,
  };
}
