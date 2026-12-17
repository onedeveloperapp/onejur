"use client";

// How the firm's client pays it (FI-034) and the firm's reminders of payment turned on or off (FI-035, FI-040): the
// Pix key the firm already uses, of its kind, the name the bank shows and a link the firm already uses, at least one of
// the key and the link (both cleared take the way to pay away); and, for who manages the firm account, the switch of
// the reminders, which says what the reminder writes or that with no way to pay nothing goes. OneJur never makes a Pix,
// a boleto or a link. Saved, it says so in place; a refusal beside its field. The form is written in the side panel of
// its card, which closes once it saved and says so beside its button; turning the reminders on is asked first, saying
// who gets them, when and in whose name, and the outcome stays in the card (the review of 2026-12-17, financeiro-13
// and -15).
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmButton } from "../../../ui/acts-menu.tsx";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { PIX_KINDS, type PixKind } from "./contas-pagamento.ts";
import { usePanelSaved } from "./register-panel.tsx";

export interface PaymentInfoWords {
  kind: string;
  kinds: Record<PixKind, string>;
  none: string;
  key: string;
  beneficiary: string;
  beneficiaryHint: string;
  link: string;
  linkHint: string;
  save: string;
  saving: string;
  saved: string;
  errors: Record<string, string>;
  failed: string;
}

export function PaymentInfoForm({
  info,
  words,
  save,
}: {
  info: { pix_kind: string | null; pix_key: string | null; beneficiary: string | null; link: string | null };
  words: PaymentInfoWords;
  save: (fields: Record<string, string | null>) => Promise<{ code: string | null }>;
}) {
  const router = useRouter();
  const panelSaved = usePanelSaved();
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const said = (field: string) => (error?.field === field ? error.text : null);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const get = (key: string) => String(data.get(key) ?? "").trim() || null;
        start(async () => {
          const result = await save({
            pix_kind: get("pix_kind"),
            pix_key: get("pix_key"),
            beneficiary: get("beneficiary"),
            link: get("link"),
          });
          if (result.code) {
            setSaved(false);
            setError({
              field: ["pix_kind", "pix_key", "beneficiary", "link"].includes(result.code) ? result.code : "_",
              text: words.errors[result.code] ?? words.failed,
            });
            return;
          }
          setError(null);
          router.refresh();
          if (panelSaved) panelSaved(words.saved);
          else setSaved(true);
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="pix_kind"
          label={words.kind}
          placeholder={words.none}
          defaultValue={info.pix_kind ?? ""}
          options={PIX_KINDS.map((kind) => ({ value: kind, label: words.kinds[kind] }))}
          error={said("pix_kind")}
        />
        <Field
          name="pix_key"
          label={words.key}
          defaultValue={info.pix_key ?? ""}
          maxLength={140}
          error={said("pix_key")}
        />
        <Field
          name="beneficiary"
          label={words.beneficiary}
          hint={words.beneficiaryHint}
          defaultValue={info.beneficiary ?? ""}
          maxLength={120}
          error={said("beneficiary")}
        />
        <Field
          name="link"
          label={words.link}
          hint={words.linkHint}
          type="url"
          inputMode="url"
          defaultValue={info.link ?? ""}
          maxLength={300}
          error={said("link")}
        />
      </div>
      {error?.field === "_" ? (
        <p role="alert" className="text-text-primary text-sm">
          {error.text}
        </p>
      ) : null}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {saved ? (
          <span role="status" className="text-text-muted text-sm">
            {words.saved}
          </span>
        ) : null}
      </div>
    </form>
  );
}

export interface RemindersSwitchWords {
  turnOn: string;
  turnOff: string;
  /** The question before turning them on: who gets them, when and in whose name. */
  confirmTitle: string;
  confirmLine: string;
  back: string;
  saidOn: string;
  saidOff: string;
  saving: string;
  errors: Record<string, string>;
  failed: string;
}

export function RemindersSwitch({
  on,
  words,
  set,
}: {
  on: boolean;
  words: RemindersSwitchWords;
  set: (on: boolean) => Promise<{ code: string | null }>;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const turn = async (next: boolean) => {
    const result = await set(next);
    if (!result.code) {
      setSaid(next ? words.saidOn : words.saidOff);
      router.refresh();
    }
    return result;
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      {on ? (
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const result = await turn(false);
              setError(result.code ? (words.errors[result.code] ?? words.failed) : null);
            })
          }
        >
          {pending ? words.saving : words.turnOff}
        </Button>
      ) : (
        <ConfirmButton
          act={{
            key: "lembretes",
            label: words.turnOn,
            title: words.confirmTitle,
            line: words.confirmLine,
            confirm: words.turnOn,
            run: () => turn(true),
          }}
          words={{
            back: words.back,
            confirm: words.turnOn,
            save: words.turnOn,
            working: words.saving,
            failed: words.failed,
            errors: words.errors,
          }}
        />
      )}
      {said ? (
        <span role="status" className="text-text-muted text-sm">
          {said}
        </span>
      ) : null}
      {error ? (
        <p role="alert" className="text-text-primary text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
