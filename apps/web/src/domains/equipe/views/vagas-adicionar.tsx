"use client";

// Adding a candidate to an open vacancy (parity TR-070, TR-071), for who manages the selection: a résumé the firm
// received or somebody sent (the file first: OneJur reads it without the picture right after; the name and the
// contact are typed, since OneJur never reads them for the selection), or a person of the talent bank, who comes with
// the résumé and the agreement they gave. What was typed stays when the act is refused. Where the candidate comes from
// is a choice of three, never three primary buttons beside the one that adds; the résumé is chosen by the kit's own
// button, in Portuguese, with the chosen file's name said beside it.
import { putSigned } from "@onejur/storage/put";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button, buttonClass } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { PhoneField } from "../../../ui/phone-field.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { HIRING_LIMITS as L, RESUME_ACCEPT } from "./vagas-tipos.ts";

type How = "manual" | "indicacao" | "banco";

export interface AddCandidateWords {
  how: string;
  hows: Record<How, string>;
  resume: string;
  resumeChoose: string;
  resumeNone: string;
  resumeHint: string;
  name: string;
  email: string;
  phone: string;
  bankPerson: string;
  bankChoose: string;
  bankNone: string;
  save: string;
  sending: string;
  saving: string;
  failed: string;
  errors: Record<string, string>;
}

export interface AddCandidateActions {
  start: (file: {
    name: string;
    mime: string;
    bytes: number;
  }) => Promise<{ code: null; fileId: string; uploadUrl: string } | { code: string }>;
  add: (
    input:
      | { source: "manual" | "indicacao"; name: string; email: string; phone: string; file: string | null }
      | { source: "banco"; candidate: string },
  ) => Promise<{ code: string | null }>;
}

export function AddCandidateForm({
  vacancy,
  bank,
  actions,
  words,
}: {
  vacancy: string;
  bank: readonly { id: string; name: string }[];
  actions: AddCandidateActions;
  words: AddCandidateWords;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [how, setHow] = useState<How>("manual");
  const [person, setPerson] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [step, setStep] = useState<"idle" | "sending" | "saving">("idle");
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const fail = (code: string) => {
    setError(words.errors[code] ?? words.failed);
    setStep("idle");
  };

  const send = async (form: FormData) => {
    const name = String(form.get("name") ?? "");
    const email = String(form.get("email") ?? "");
    const phone = String(form.get("phone") ?? "");
    setError(null);
    if (how === "banco") {
      if (!person) return fail("not_in_bank");
      setStep("saving");
      const done = await actions.add({ source: "banco", candidate: person }).catch(() => ({ code: "failed" }));
      if (done.code) return fail(done.code);
    } else {
      const file = input.current?.files?.[0] ?? null;
      let fileId: string | null = null;
      if (file) {
        setStep("sending");
        const mime = file.type || "application/octet-stream";
        const started = await actions
          .start({ name: file.name.slice(0, L.fileName.max) || "curriculo", mime, bytes: file.size })
          .catch(() => ({ code: "failed" }));
        if (started.code !== null || !("fileId" in started)) return fail(started.code ?? "failed");
        const put = await putSigned(started.uploadUrl, file, mime);
        if (!put.ok) return fail("storage_refused");
        fileId = started.fileId;
      }
      setStep("saving");
      const done = await actions
        .add({ source: how, name, email, phone, file: fileId })
        .catch(() => ({ code: "failed" }));
      if (done.code) return fail(done.code);
    }
    setStep("idle");
    start(() => {
      router.replace(`/equipe/vagas?vaga=${vacancy}`);
      router.refresh();
    });
  };

  const busy = step !== "idle";
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void send(new FormData(event.currentTarget));
      }}
    >
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="text-text-primary mb-2 p-0 text-sm font-semibold">{words.how}</legend>
        <div className="flex flex-wrap gap-2">
          {(["manual", "indicacao", "banco"] as const).map((h) => (
            <label
              key={h}
              className="border-grey-200 text-text-primary has-[:checked]:border-primary has-[:checked]:bg-primary-tint has-[:focus-visible]:outline-primary inline-flex h-9 cursor-pointer items-center rounded-full border px-3.5 text-sm font-semibold has-[:focus-visible]:outline-2"
            >
              <input
                type="radio"
                name="source"
                value={h}
                className="sr-only"
                checked={how === h}
                onChange={() => setHow(h)}
              />
              {words.hows[h]}
            </label>
          ))}
        </div>
      </fieldset>
      {how === "banco" ? (
        bank.length > 0 ? (
          <SelectField
            name="candidate"
            label={words.bankPerson}
            value={person}
            onChange={(event) => setPerson(event.target.value)}
            placeholder={words.bankChoose}
            options={bank.map((b) => ({ value: b.id, label: b.name }))}
          />
        ) : (
          <p className="text-text-muted m-0 text-sm">{words.bankNone}</p>
        )
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <span id="curriculo-rotulo" className="text-text-primary text-sm font-semibold">
              {words.resume}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="curriculo-arquivo"
                className={buttonClass("outline", "md", busy ? "pointer-events-none opacity-60" : "cursor-pointer")}
              >
                {words.resumeChoose}
              </label>
              <input
                ref={input}
                id="curriculo-arquivo"
                type="file"
                accept={RESUME_ACCEPT}
                className="sr-only"
                disabled={busy}
                aria-labelledby="curriculo-rotulo"
                aria-describedby="curriculo-arquivo-nome curriculo-arquivo-dica"
                onChange={(event) => setPicked(event.target.files?.[0]?.name ?? null)}
              />
              <span id="curriculo-arquivo-nome" className="text-text-secondary-dark min-w-0 truncate text-sm">
                {picked ?? words.resumeNone}
              </span>
            </div>
            <p id="curriculo-arquivo-dica" className="text-text-muted m-0 text-xs">
              {words.resumeHint}
            </p>
          </div>
          <Field
            name="name"
            label={words.name}
            required
            minLength={L.name.min}
            maxLength={L.name.max}
            autoComplete="off"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="email" type="email" label={words.email} maxLength={L.email.max} autoComplete="off" />
            <PhoneField name="phone" label={words.phone} maxLength={20} />
          </div>
        </>
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" className="self-start" disabled={busy || (how === "banco" && bank.length === 0)}>
        {step === "sending" ? words.sending : step === "saving" ? words.saving : words.save}
      </Button>
    </form>
  );
}
