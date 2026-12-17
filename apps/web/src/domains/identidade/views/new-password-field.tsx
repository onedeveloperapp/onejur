"use client";

// A new password with its rules in sight (parity ID-001, ID-006; the review of 2026-12-17, settings-setup-23): each of
// the four rules of `passwordMissing` is ticked as the person types, so a refusal never comes as a surprise after the
// send. The same rule the server checks, read in the browser.
import { CheckCircleIcon, CircleIcon } from "@phosphor-icons/react/ssr";
import { useState } from "react";
import { Field } from "../../../ui/field.tsx";
import { passwordMissing, type PasswordRule } from "../rules.ts";

export interface NewPasswordWords {
  label: string;
  rules: Record<PasswordRule, string>;
  /** Said to a reader beside each rule: met or still missing. */
  met: string;
  missing: string;
}

const ORDER: PasswordRule[] = ["length", "upper", "lower", "symbol"];

export function NewPasswordField({
  words,
  error,
  name = "password",
}: {
  words: NewPasswordWords;
  error?: string | null;
  name?: string;
}) {
  const [value, setValue] = useState("");
  const missing = new Set(passwordMissing(value));
  return (
    <Field
      name={name}
      label={words.label}
      type="password"
      autoComplete="new-password"
      required
      minLength={8}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      error={error}
      hint={
        <ul className="flex flex-col gap-1">
          {ORDER.map((rule) => {
            const met = value.length > 0 && !missing.has(rule);
            return (
              <li key={rule} className="flex items-center gap-1.5">
                {met ? (
                  <CheckCircleIcon size={16} weight="fill" aria-hidden className="text-success shrink-0" />
                ) : (
                  <CircleIcon size={16} aria-hidden className="text-text-muted shrink-0" />
                )}
                <span>{words.rules[rule]}</span>
                <span className="sr-only">{met ? words.met : words.missing}</span>
              </li>
            );
          })}
        </ul>
      }
    />
  );
}
