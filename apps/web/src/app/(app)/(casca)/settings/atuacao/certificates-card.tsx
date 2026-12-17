"use client";

// The lawyer's certificate in each court system they file in by hand or through their extension (TB-077): its kind,
// who issued it, until when it is valid, and the checks of their own computer, said here; never the certificate itself.
// "Não uso certificado aqui" leaves only the kind: the issuer, the validity and the checks belong to a certificate, and
// saving it so clears them. What came of saving is said where the person acted.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { ToggleChip } from "../../../../../ui/toggle-chip.tsx";
import { saveCertificateAction } from "./actions.ts";

type Kind = "a1" | "a3_token" | "a3_card" | "cloud";
type Check = "access" | "signer" | "validity" | "authenticator";
type System = "projudi" | "eproc" | "pje" | "esaj" | "outro";

export interface CertificateWords {
  kind: string;
  kinds: Record<Kind, string>;
  none: string;
  issuer: string;
  validUntil: string;
  checks: Record<Check, string>;
  checksTitle: string;
  save: string;
  saved: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

export function CertificateForm({
  system,
  checks,
  value,
  words,
}: {
  system: System;
  checks: Check[];
  value: { kind: Kind; issuer: string | null; valid_until: string | null; checks: Check[] } | null;
  words: CertificateWords;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind | "">(value?.kind ?? "");
  const [issuer, setIssuer] = useState(value?.issuer ?? "");
  const [until, setUntil] = useState(value?.valid_until ?? "");
  const [done, setDone] = useState<Check[]>(value?.checks ?? []);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const save = async () => {
    setBusy(true);
    setSaid(null);
    const result = await saveCertificateAction({
      system,
      kind: kind || null,
      issuer: kind ? issuer : "",
      validUntil: kind ? until : "",
      checks: kind ? done : [],
    }).catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    setSaid(words.saved);
    start(() => router.refresh());
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          name={`tipo-${system}`}
          label={words.kind}
          value={kind}
          options={[
            { value: "", label: words.none },
            ...(["a1", "a3_token", "a3_card", "cloud"] as const).map((k) => ({ value: k, label: words.kinds[k] })),
          ]}
          onChange={(e) => setKind(e.target.value as Kind | "")}
        />
        {kind ? (
          <>
            <Field
              name={`emissor-${system}`}
              label={words.issuer}
              value={issuer}
              maxLength={80}
              onChange={(e) => setIssuer(e.target.value)}
            />
            <Field
              name={`validade-${system}`}
              label={words.validUntil}
              type="date"
              value={until}
              onChange={(e) => setUntil(e.target.value)}
            />
          </>
        ) : null}
      </div>
      {kind ? (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="text-text-secondary-dark mb-1 text-sm">{words.checksTitle}</legend>
          <span className="flex flex-wrap gap-2">
            {checks.map((check) => (
              <ToggleChip
                key={check}
                name={`posto-${system}-${check}`}
                checked={done.includes(check)}
                onChange={(e) => setDone(e.target.checked ? [...done, check] : done.filter((c) => c !== check))}
              >
                {words.checks[check]}
              </ToggleChip>
            ))}
          </span>
        </fieldset>
      ) : null}
      <span>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void save()}>
          {busy ? words.working : words.save}
        </Button>
      </span>
      {said ? (
        <p className="text-text-primary m-0 text-sm" role="status">
          {said}
        </p>
      ) : null}
    </div>
  );
}
