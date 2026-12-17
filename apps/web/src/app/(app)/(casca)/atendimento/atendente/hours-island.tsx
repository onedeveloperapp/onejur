"use client";

// A lawyer's way of meeting clients on the Horários tab (parity AT-032, AT-057): how long a meeting takes, the gap after
// it, the way (a call on WhatsApp, a video room by its link, the office) and the weekly hours, saved at once. A new span
// starts where the day's last one ends, one meeting long, and a span shorter than a meeting is said in its line while it
// is typed; each line keeps "Tirar" at its head, on a phone too. What is typed stays when the database refuses; the
// outcome is said where the person acted.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { nextSpan, shortSpan } from "../../../../../domains/atendimento/client.ts";
import type { LawyerHours, MeetingSpan } from "../../../../../domains/atendimento/index.ts";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { saveMeetingHoursAction } from "./actions.ts";

type Words = Record<string, string>;

const MINUTES = [15, 20, 30, 45, 60, 90];
const GAPS = [0, 5, 10, 15, 20, 30, 45, 60];

export function HoursEditor({
  lawyer,
  days,
  words,
  errors,
}: {
  lawyer: LawyerHours;
  days: string[];
  words: Words;
  errors: Words;
}) {
  const router = useRouter();
  const [minutes, setMinutes] = useState(lawyer.minutes);
  const [gap, setGap] = useState(lawyer.gap);
  const [mode, setMode] = useState(lawyer.mode);
  const [link, setLink] = useState(lawyer.video_link ?? "");
  const [spans, setSpans] = useState<MeetingSpan[]>(lawyer.hours);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const change = (index: number, patch: Partial<MeetingSpan>) =>
    setSpans((was) => was.map((span, at) => (at === index ? { ...span, ...patch } : span)));
  const save = async () => {
    setBusy(true);
    setSaid(null);
    const done = await saveMeetingHoursAction({ user: lawyer.user_id, minutes, gap, mode, link, spans }).catch(
      () => null,
    );
    setBusy(false);
    if (!done || !done.ok) return setSaid(done && !done.ok ? (errors[done.code] ?? words.failed!) : words.failed!);
    setSaid(spans.length === 0 ? words.saved_none! : words.saved!);
    start(() => router.refresh());
  };
  const id = lawyer.user_id.slice(0, 8);
  const next = nextSpan(spans, minutes);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField
          name={`duracao-${id}`}
          label={words.minutes!}
          value={String(minutes)}
          options={MINUTES.map((value) => ({ value: String(value), label: `${value} min` }))}
          onChange={(e) => setMinutes(Number(e.target.value))}
        />
        <SelectField
          name={`intervalo-${id}`}
          label={words.gap!}
          value={String(gap)}
          options={GAPS.map((value) => ({ value: String(value), label: value === 0 ? words.no_gap! : `${value} min` }))}
          onChange={(e) => setGap(Number(e.target.value))}
        />
        <SelectField
          name={`forma-${id}`}
          label={words.mode!}
          value={mode}
          options={[
            { value: "call", label: words.mode_call! },
            { value: "video", label: words.mode_video! },
            { value: "office", label: words.mode_office! },
          ]}
          onChange={(e) => setMode(e.target.value as LawyerHours["mode"])}
        />
      </div>
      {mode === "video" ? (
        <Field
          name={`link-${id}`}
          type="url"
          label={words.link!}
          hint={words.link_hint}
          value={link}
          maxLength={300}
          onChange={(e) => setLink(e.target.value)}
        />
      ) : null}
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="text-text-primary mb-2 text-sm font-semibold">{words.spans}</legend>
        {spans.length === 0 ? <p className="text-text-muted m-0 text-sm">{words.no_spans}</p> : null}
        {spans.map((span, index) => (
          <div key={index} className="border-grey-100 flex flex-col gap-2 rounded-lg border p-3">
            <span className="flex items-center justify-between gap-2">
              <span className="text-text-primary text-sm font-semibold">
                {words.span!.replace("{n}", String(index + 1))}
              </span>
              <Button size="sm" variant="text" onClick={() => setSpans((was) => was.filter((_, at) => at !== index))}>
                {words.remove}
              </Button>
            </span>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-3">
              <SelectField
                name={`dia-${id}-${index}`}
                label={words.day!}
                value={String(span.dia)}
                options={days.map((day, value) => ({ value: String(value), label: day }))}
                onChange={(e) => change(index, { dia: Number(e.target.value) })}
              />
              <Field
                name={`de-${id}-${index}`}
                type="time"
                label={words.from!}
                value={span.de}
                onChange={(e) => change(index, { de: e.target.value })}
              />
              <Field
                name={`ate-${id}-${index}`}
                type="time"
                label={words.until!}
                value={span.ate}
                onChange={(e) => change(index, { ate: e.target.value })}
              />
            </div>
            {span.de && span.ate && shortSpan(span, minutes) ? (
              <p role="status" className="text-text-primary m-0 text-sm">
                {words.short!.replace("{minutes}", String(minutes))}
              </p>
            ) : null}
          </div>
        ))}
        <span className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            disabled={next === null}
            aria-describedby={next === null ? `sem-espaco-${id}` : undefined}
            onClick={() => {
              if (next) setSpans((was) => [...was, next]);
            }}
          >
            {words.add}
          </Button>
          {next === null ? (
            <span id={`sem-espaco-${id}`} className="text-text-secondary-dark text-sm">
              {words.add_none}
            </span>
          ) : null}
        </span>
      </fieldset>
      <Button className="self-start" onClick={() => void save()} disabled={busy}>
        {busy ? words.saving : words.save}
      </Button>
      {said ? (
        <p role="status" className="text-text-primary m-0 text-sm">
          {said}
        </p>
      ) : null}
    </div>
  );
}
