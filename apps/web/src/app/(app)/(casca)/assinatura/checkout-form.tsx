"use client";

// Buying a plan (parity ID-049): the plan, how often to pay (only when some plan is sold yearly), Pix or card, and who
// pays, filled from what OneJur already holds (the last billing profile, else the firm's name, e-mail and office). The
// one button keeps who pays and opens the purchase; the page then shows how to pay. Each refusal is said at its field,
// and what was typed stays.
import { useState } from "react";
import { Button } from "../../../../ui/button.tsx";
import { CepField } from "../../../../ui/cep-field.tsx";
import { ChoiceCard } from "../../../../ui/choice-card.tsx";
import { DocumentField } from "../../../../ui/document-field.tsx";
import { Field } from "../../../../ui/field.tsx";
import { useKeptForm } from "../../../../ui/kept-form.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { PhoneField } from "../../../../ui/phone-field.tsx";
import { checkoutAction } from "./actions.ts";

export interface CheckoutPlan {
  key: string;
  name: string;
  /** The price said in each cycle the plan is sold in ("R$ 199,00 por mês"), or null where it is not. */
  price: { monthly: string | null; yearly: string | null };
  /** Its limits, one line each ("Até 10 pessoas na equipe"). */
  lines: string[];
  current: boolean;
}

export interface PayerValues {
  name: string;
  document: string;
  email: string;
  postalCode: string;
  addressNumber: string;
  phone: string;
}

export interface CheckoutWords {
  planLegend: string;
  cycleLegend: string;
  cycle: { monthly: string; yearly: string };
  notInCycle: { monthly: string; yearly: string };
  current: string;
  methodLegend: string;
  method: { pix: string; credit_card: string };
  methodLine: { pix: string; credit_card: string };
  payerLegend: string;
  payerLine: string;
  fields: Record<keyof PayerValues, string>;
  documentInvalid: string;
  go: string;
  going: string;
  failed: string;
  errors: Record<string, string>;
}

const FIELD_OF: Record<string, keyof PayerValues | "plan"> = {
  name_invalid: "name",
  document_invalid: "document",
  email_invalid: "email",
  postal_code_invalid: "postalCode",
  number_invalid: "addressNumber",
  phone_invalid: "phone",
  plan_not_for_sale: "plan",
  cycle_not_offered: "plan",
  choose_plan: "plan",
};

export function CheckoutForm({
  plans,
  chosen,
  payer,
  words,
}: {
  plans: CheckoutPlan[];
  chosen: string | null;
  payer: PayerValues;
  words: CheckoutWords;
}) {
  const { state, pending, form } = useKeptForm(checkoutAction, { code: null, done: false });
  const yearly = plans.some((plan) => plan.price.yearly);
  const monthly = plans.some((plan) => plan.price.monthly);
  const [cycle, setCycle] = useState<"monthly" | "yearly">(monthly ? "monthly" : "yearly");
  const sold = (plan: CheckoutPlan) => plan.price[cycle] !== null;
  const first = plans.find((plan) => plan.key === chosen && sold(plan)) ?? plans.find(sold);
  const [plan, setPlan] = useState<string | null>(first?.key ?? null);
  const picked = plans.find((p) => p.key === plan && sold(p)) ? plan : null;

  const error = state.code ? (words.errors[state.code] ?? words.failed) : null;
  const at = state.code ? FIELD_OF[state.code] : undefined;
  const errorAt = (field: keyof PayerValues) => (at === field ? error : null);
  const f = words.fields;
  return (
    <form {...form} className="flex flex-col gap-6">
      {yearly && monthly ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-text-primary mb-1 text-base font-bold">{words.cycleLegend}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["monthly", "yearly"] as const).map((each) => (
              <ChoiceCard
                key={each}
                name="cycle"
                value={each}
                title={words.cycle[each]}
                checked={cycle === each}
                onChange={() => setCycle(each)}
              />
            ))}
          </div>
        </fieldset>
      ) : (
        <input type="hidden" name="cycle" value={cycle} />
      )}
      <fieldset className="flex flex-col gap-2" aria-describedby={at === "plan" ? "plano-erro" : undefined}>
        <legend className="text-text-primary mb-1 text-base font-bold">{words.planLegend}</legend>
        <div className="grid gap-2">
          {plans.map((each) => (
            <ChoiceCard
              key={each.key}
              name="plan"
              value={each.key}
              title={each.name}
              line={
                sold(each)
                  ? [each.current ? words.current : null, ...each.lines].filter(Boolean).join(" · ") || undefined
                  : words.notInCycle[cycle]
              }
              aside={each.price[cycle] ?? undefined}
              disabled={!sold(each)}
              checked={picked === each.key}
              onChange={() => setPlan(each.key)}
            />
          ))}
        </div>
        {at === "plan" && error ? (
          <p id="plano-erro" className="text-text-primary flex items-center gap-1.5 text-sm">
            <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
            {error}
          </p>
        ) : null}
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-text-primary mb-1 text-base font-bold">{words.methodLegend}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(["pix", "credit_card"] as const).map((each) => (
            <ChoiceCard
              key={each}
              name="method"
              value={each}
              title={words.method[each]}
              line={words.methodLine[each]}
              defaultChecked={each === "pix"}
            />
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-4">
        <legend className="text-text-primary mb-1 text-base font-bold">{words.payerLegend}</legend>
        <p className="text-text-secondary-dark -mt-2 text-sm">{words.payerLine}</p>
        <Field
          name="name"
          label={f.name}
          defaultValue={payer.name}
          required
          maxLength={120}
          autoComplete="organization"
          error={errorAt("name")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <DocumentField
            name="document"
            label={f.document}
            defaultValue={payer.document}
            required
            invalidMessage={words.documentInvalid}
            error={errorAt("document")}
          />
          <Field
            name="email"
            type="email"
            label={f.email}
            defaultValue={payer.email}
            required
            maxLength={254}
            autoComplete="email"
            error={errorAt("email")}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <CepField
            name="postalCode"
            label={f.postalCode}
            defaultValue={payer.postalCode}
            error={errorAt("postalCode")}
          />
          <Field
            name="addressNumber"
            label={f.addressNumber}
            defaultValue={payer.addressNumber}
            maxLength={20}
            error={errorAt("addressNumber")}
          />
          <PhoneField name="phone" label={f.phone} defaultValue={payer.phone} error={errorAt("phone")} />
        </div>
      </fieldset>
      {error && !at ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || state.done || !picked}>
          {pending || state.done ? words.going : words.go}
        </Button>
        {picked ? null : <span className="text-text-muted text-sm">{words.errors.choose_plan}</span>}
      </div>
    </form>
  );
}
