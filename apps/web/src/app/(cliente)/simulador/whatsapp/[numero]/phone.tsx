"use client";

// The simulated client's phone (parity AT-006): who the client is (a name and a WhatsApp, kept in the address so the
// page reads their conversation) and what they write; the page then reads again and shows the firm's answers.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { fileAction, sayAction } from "./actions.ts";

export interface PhoneWords {
  as: string;
  name: string;
  phone: string;
  write: string;
  send: string;
  file: string;
  sendFile: string;
  failed: string;
}

export function SimulatedPhone({
  phoneNumberId,
  name: startName,
  phone: startPhone,
  words,
}: {
  phoneNumberId: string;
  name: string;
  phone: string;
  words: PhoneWords;
}) {
  const router = useRouter();
  const [name, setName] = useState(startName);
  const [phone, setPhone] = useState(startPhone);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();

  const send = async () => {
    setBusy(true);
    setFailed(false);
    const digits = phone.replace(/\D/gu, "");
    const done = await sayAction({ phoneNumberId, phone: digits, name, text }).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setFailed(true);
    setText("");
    start(() => router.replace(`/simulador/whatsapp/${phoneNumberId}?de=${digits}&nome=${encodeURIComponent(name)}`));
  };

  const sendFile = async (form: FormData) => {
    setBusy(true);
    setFailed(false);
    const digits = phone.replace(/\D/gu, "");
    form.set("numero", phoneNumberId);
    form.set("de", digits);
    form.set("nome", name);
    form.set("legenda", text);
    const done = await fileAction(form).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setFailed(true);
    setText("");
    start(() => router.replace(`/simulador/whatsapp/${phoneNumberId}?de=${digits}&nome=${encodeURIComponent(name)}`));
  };

  return (
    <section className="bg-background-paper border-grey-100 flex flex-col gap-3 rounded-xl border p-4">
      <span className="text-text-secondary-dark text-sm font-bold">{words.as}</span>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-sm">
          {words.name}
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="border-grey-200 h-10 rounded-md border px-2 text-base"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {words.phone}
          <input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            inputMode="numeric"
            className="border-grey-200 h-10 rounded-md border px-2 text-base"
          />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        {words.write}
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={3}
          className="border-grey-200 rounded-md border p-2 text-base"
        />
      </label>
      <button
        type="button"
        onClick={() => void send()}
        disabled={busy || text.trim().length === 0 || name.trim().length === 0}
        className="bg-primary-fill text-text-contrast h-11 rounded-md px-4 font-bold disabled:opacity-60"
      >
        {words.send}
      </button>
      <form action={(form) => void sendFile(form)} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          {words.file}
          <input name="arquivo" type="file" accept="image/*,application/pdf" className="text-sm" />
        </label>
        <button
          type="submit"
          disabled={busy || name.trim().length === 0}
          className="border-grey-200 text-text-primary h-11 rounded-md border px-4 font-bold disabled:opacity-60"
        >
          {words.sendFile}
        </button>
      </form>
      {failed ? (
        <p role="status" className="text-text-primary m-0 text-sm">
          {words.failed}
        </p>
      ) : null}
    </section>
  );
}
