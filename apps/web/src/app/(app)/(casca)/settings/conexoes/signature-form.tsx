"use client";

// The firm's signature account (parity CA-050): ZapSign or D4Sign, chosen by a card, with the token the platform gives
// and whether it is an account of test; a D4Sign account with several safes answers them, and the person chooses one
// and sends again. Conexões has the fields in a form of their own, which clears once the server sealed the token; the
// setup's step "Assinatura" has them inside the step's form, with the state in the flow, so its "Continuar" connects
// what was typed too. A refusal is said beside the button with what was typed kept.
import { useState } from "react";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import { Button } from "../../../../../ui/button.tsx";
import { ChoiceCard } from "../../../../../ui/choice-card.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { useKeptForm } from "../../../../../ui/kept-form.ts";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { Switch } from "../../../../../ui/switch.tsx";
import { connectSignatureAction, connectSimulatorAction, type SignatureState } from "./actions.ts";

export interface SignatureWords {
  method: string;
  zapsign: string;
  zapsignLine: string;
  d4sign: string;
  d4signLine: string;
  token: string;
  tokenD4sign: string;
  crypt: string;
  safe: string;
  safeHint: string;
  safePlaceholder: string;
  sandbox: string;
  note: string;
  save: string;
  saving: string;
  saved: string;
  change: string;
  keep: string;
  inUse: string;
  failed: string;
  errors: Record<string, string>;
  /** The stand-in of a signature platform, where it is offered. */
  simulator: {
    label: string;
    title: string;
    line: string;
    confirm: string;
    lead: string;
    acts: {
      back: string;
      confirm: string;
      save: string;
      working: string;
      failed: string;
      errors: Record<string, string>;
    };
  };
}

export const FRESH_SIGNATURE: SignatureState = { code: null, saved: false, safes: null };

type Method = "zapsign" | "d4sign";

function SignatureFields({
  words,
  place,
  method,
  onMethod,
  safes,
}: {
  words: SignatureWords;
  place: string;
  method: Method;
  onMethod: (method: Method) => void;
  safes: SignatureState["safes"];
}) {
  const id = (name: string) => `${place}-signature-${name}`;
  return (
    <>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-text-primary mb-2 text-sm font-semibold">{words.method}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <ChoiceCard
            name="method"
            value="zapsign"
            title={words.zapsign}
            line={words.zapsignLine}
            checked={method === "zapsign"}
            onChange={() => onMethod("zapsign")}
          />
          <ChoiceCard
            name="method"
            value="d4sign"
            title={words.d4sign}
            line={words.d4signLine}
            checked={method === "d4sign"}
            onChange={() => onMethod("d4sign")}
          />
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id={id("token")}
          name="token"
          type="password"
          label={method === "zapsign" ? words.token : words.tokenD4sign}
          autoComplete="off"
          maxLength={400}
        />
        {method === "d4sign" ? (
          <Field
            id={id("crypt")}
            name="cryptKey"
            type="password"
            label={words.crypt}
            autoComplete="off"
            maxLength={400}
          />
        ) : null}
      </div>
      {method === "d4sign" && safes ? (
        <SelectField
          id={id("safe")}
          name="safe"
          label={words.safe}
          hint={words.safeHint}
          placeholder={words.safePlaceholder}
          options={safes.map((safe) => ({ value: safe.uuid, label: safe.name }))}
        />
      ) : null}
      <Switch name="sandbox" value="1" label={words.sandbox} />
      <p className="text-text-muted m-0 text-xs">{words.note}</p>
    </>
  );
}

/** What the last try came to, beside its button: a refusal in its words, or that the account is connected. */
function Outcome({ words, state, pending }: { words: SignatureWords; state: SignatureState; pending: boolean }) {
  if (pending) return null;
  if (state.code && state.code !== "signature_choose_safe") {
    return (
      <p role="alert" className="text-text-primary flex items-center gap-1.5 text-sm">
        <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
        {words.errors[state.code] ?? words.failed}
      </p>
    );
  }
  if (state.code === "signature_choose_safe") {
    return (
      <span role="status" className="text-text-primary text-sm">
        {words.safeHint}
      </span>
    );
  }
  return state.saved ? (
    <span role="status" className="text-text-muted text-sm">
      {words.saved}
    </span>
  ) : null;
}

/** The account in use, and the stand-in where it is offered while none is. */
function InUse({
  words,
  inUse,
  simulator,
  place,
}: {
  words: SignatureWords;
  inUse: string | null;
  simulator: boolean;
  place: string;
}) {
  if (inUse) {
    return <p className="text-text-primary m-0 text-sm font-semibold">{words.inUse.replace("{label}", inUse)}</p>;
  }
  if (!simulator) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-text-muted m-0 text-sm">{words.simulator.lead}</p>
      <ConfirmButton
        act={{
          key: `connect-simulator-${place}`,
          label: words.simulator.label,
          title: words.simulator.title,
          line: words.simulator.line,
          run: connectSimulatorAction,
        }}
        words={words.simulator.acts}
      />
    </div>
  );
}

/** Conexões: the account in use, and the way to connect one in a form of its own (behind "Trocar" once one is in use). */
export function SignatureConnect({
  words,
  place,
  inUse,
  simulator,
}: {
  words: SignatureWords;
  place: string;
  inUse: string | null;
  simulator: boolean;
}) {
  const [open, setOpen] = useState(inUse === null);
  const [method, setMethod] = useState<Method>("zapsign");
  const { state, pending, form } = useKeptForm(connectSignatureAction, FRESH_SIGNATURE, (s) => s.saved);
  return (
    <div className="flex flex-col gap-4">
      <InUse words={words} inUse={inUse} simulator={simulator} place={place} />
      {open ? (
        <form {...form} className="flex flex-col gap-4">
          <SignatureFields words={words} place={place} method={method} onMethod={setMethod} safes={state.safes} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="outline" disabled={pending}>
              {pending ? words.saving : words.save}
            </Button>
            {inUse ? (
              <Button variant="text" onClick={() => setOpen(false)}>
                {words.keep}
              </Button>
            ) : null}
            <Outcome words={words} state={state} pending={pending} />
          </div>
        </form>
      ) : (
        <Button variant="outline" className="self-start" onClick={() => setOpen(true)}>
          {words.change}
        </Button>
      )}
    </div>
  );
}

/**
 * The setup's step "Assinatura": the same fields inside the step's own form (a form never goes inside another), its
 * state kept by the flow, so the button here and the step's "Continuar" connect alike.
 */
export function SignatureInStep({
  words,
  inUse,
  simulator,
  state,
  pending,
  onConnect,
}: {
  words: SignatureWords;
  inUse: string | null;
  simulator: boolean;
  state: SignatureState;
  pending: boolean;
  onConnect: (form: HTMLFormElement) => void;
}) {
  const [open, setOpen] = useState(inUse === null);
  const [method, setMethod] = useState<Method>("zapsign");
  return (
    <div className="flex flex-col gap-4">
      <InUse words={words} inUse={inUse} simulator={simulator} place="passo" />
      {open ? (
        <>
          <SignatureFields words={words} place="passo" method={method} onMethod={setMethod} safes={state.safes} />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={(event) => {
                const form = event.currentTarget.form;
                if (form) onConnect(form);
              }}
            >
              {pending ? words.saving : words.save}
            </Button>
            {inUse ? (
              <Button variant="text" onClick={() => setOpen(false)}>
                {words.keep}
              </Button>
            ) : null}
            <Outcome words={words} state={state} pending={pending} />
          </div>
        </>
      ) : (
        <Button variant="outline" className="self-start" onClick={() => setOpen(true)}>
          {words.change}
        </Button>
      )}
    </div>
  );
}
