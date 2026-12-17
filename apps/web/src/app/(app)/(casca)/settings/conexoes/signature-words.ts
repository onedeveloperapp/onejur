// The words of the firm's signature account (parity CA-050), for Conexões and the setup's step "Assinatura", said on
// the server from the identity domain's catalog: the island carries no catalog.
import { identityRefusals, identityTemplate, identityWords as t } from "../../../../../domains/identidade/index.ts";
import type { SignatureWords } from "./signature-form.tsx";

/** Every code connecting an account may be refused with, so none is said in the general words. */
export const SIGNATURE_REFUSALS = [
  "not_allowed",
  "failed",
  "vault_unavailable",
  "origin_missing",
  "signature_fields",
  "signature_token_refused",
  "signature_provider_unavailable",
  "signature_rate_limited",
  "signature_api_plan",
  "signature_no_safe",
  "signature_safe_unknown",
] as const;

export function signatureWords(): SignatureWords {
  return {
    method: t("connections.signature_method"),
    zapsign: "ZapSign",
    zapsignLine: t("connections.signature_zapsign_line"),
    d4sign: "D4Sign",
    d4signLine: t("connections.signature_d4sign_line"),
    token: t("connections.signature_token"),
    tokenD4sign: t("connections.signature_token_d4sign"),
    crypt: t("connections.signature_crypt"),
    safe: t("connections.signature_safe"),
    safeHint: t("connections.signature_safe_hint"),
    safePlaceholder: t("connections.signature_safe_placeholder"),
    sandbox: t("connections.signature_sandbox"),
    note: t("connections.signature_note"),
    save: t("connections.signature_save"),
    saving: t("connections.signature_saving"),
    saved: t("connections.signature_saved"),
    change: t("connections.signature_change"),
    keep: t("connections.signature_keep"),
    inUse: identityTemplate("connections.signature_in_use"),
    failed: t("error.failed"),
    errors: identityRefusals(SIGNATURE_REFUSALS),
    simulator: {
      label: t("connections.signature_simulator"),
      title: t("connections.signature_simulator_title"),
      line: t("connections.signature_simulator_confirm"),
      confirm: t("settings.confirm"),
      lead: t("connections.signature_simulator_line"),
      acts: {
        back: t("settings.back"),
        confirm: t("settings.confirm"),
        save: t("settings.save"),
        working: t("settings.working"),
        failed: t("error.failed"),
        errors: identityRefusals(["not_allowed", "not_found", "simulator_off", "vault_unavailable"]),
      },
    },
  };
}
