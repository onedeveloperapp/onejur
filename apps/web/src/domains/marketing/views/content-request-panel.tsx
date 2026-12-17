"use client";

// A piece a person of the firm asks for in their own words (parity MK-082, MK-A08): what it must say, the format (OneJur
// chooses by the subject unless the person picks a carousel, a post or a story), where it goes when the firm has both
// networks, its area when the Conteúdo reads more than one, and the day, the next free one proposed by OneJur. A side
// panel opened by the address (?pedir=1); its main button asks and opens the new piece's panel, where OneJur is seen
// writing it. Checked here as the database checks it again; the kit's guard asks before what was typed is lost. The
// reel and the animated story wait for the video (MK-079), so they are not offered.
import { XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { ChoiceCard } from "../../../ui/choice-card.tsx";
import { Drawer, PanelCancel } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { SelectField } from "../../../ui/select-field.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { CONTENT_LIMITS, requestBounds, requestDayFits, requestLine } from "./content.ts";

type Network = "instagram" | "linkedin";
type Format = "carrossel" | "post" | "story";

export interface ContentRequest {
  request: string;
  format: Format | null;
  network: Network;
  area: string | null;
  day: string;
}

type Asked = { code: string | null; piece: string | null };

const FORMATS: readonly Format[] = ["carrossel", "post", "story"];

export function ContentRequestPanel({
  networks,
  areas,
  area,
  today,
  taken,
  proposed,
  proposedWords,
  closeHref,
  ask,
  words,
}: {
  /** The firm's networks, Instagram first. */
  networks: readonly Network[];
  /** The areas the Conteúdo reads; the choice is drawn only when there are two or more. */
  areas: readonly { id: string; name: string }[];
  /** The area the page shows, proposed when it is one of them. */
  area: string | null;
  today: string;
  /** The days from today on that already hold a piece. */
  taken: readonly string[];
  /** The next free day, as OneJur proposes it (yyyy-mm-dd), and in words; null when none is free. */
  proposed: string | null;
  proposedWords: string | null;
  /** The page with no panel open: closing goes there, and the new piece's panel opens from it. */
  closeHref: string;
  ask: (input: ContentRequest) => Promise<Asked>;
  words: Record<string, string>;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  const [request, setRequest] = useState("");
  const [format, setFormat] = useState<Format | null>(null);
  const [network, setNetwork] = useState<Network>(networks[0] ?? "instagram");
  const [chosenArea, setChosenArea] = useState(area && areas.some((one) => one.id === area) ? area : "");
  const [day, setDay] = useState(proposed ?? "");
  const [tried, setTried] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const bounds = requestBounds(today);
  const line = requestLine(request);
  const requestWrong = line.length < CONTENT_LIMITS.request.min || line.length > CONTENT_LIMITS.request.max;
  const dayProblem = !requestDayFits(day, today, []) ? "day_invalid" : taken.includes(day) ? "day_taken" : null;
  const problem = requestWrong ? "asked_invalid" : dayProblem;
  const leave = () => router.push(closeHref, { scroll: false });

  const chooseNetwork = (next: Network) => {
    setNetwork(next);
    // A story goes only on Instagram: on LinkedIn, OneJur chooses again.
    if (next === "linkedin" && format === "story") setFormat(null);
  };

  const submit = () => {
    setTried(true);
    setSaid(null);
    if (problem) {
      setSaid(w(`error.${problem}`));
      return;
    }
    start(async () => {
      const result = await ask({ request: line, format, network, area: chosenArea || null, day }).catch(() => ({
        code: "failed",
        piece: null,
      }));
      if (result.code || !result.piece) {
        setSaid(words[`error.${result.code ?? "failed"}`] ?? w("error.failed"));
        return;
      }
      const joiner = closeHref.includes("?") ? "&" : "?";
      router.push(`${closeHref}${joiner}peca=${result.piece}`, { scroll: false });
      router.refresh();
    });
  };

  return (
    <Drawer
      title={w("cntr.title")}
      closeLabel={w("cntr.close")}
      closeIcon={<XIcon size={22} aria-hidden />}
      onClose={leave}
      footer={
        <div className="flex flex-col gap-2">
          {said ? (
            <p role="status" className="text-text-primary m-0 flex items-center gap-2 text-sm font-semibold">
              <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
              {said}
            </p>
          ) : null}
          <span className="flex flex-wrap items-center gap-2">
            <Button disabled={pending} onClick={submit}>
              {w("cntr.ask")}
            </Button>
            <PanelCancel disabled={pending}>{w("cntr.cancel")}</PanelCancel>
          </span>
        </div>
      }
    >
      <p className="text-text-secondary-dark m-0 text-sm">{w("cntr.lead")}</p>
      <TextAreaField
        name="pedido"
        label={w("cntr.request")}
        hint={w("cntr.request_hint")}
        rows={5}
        maxLength={CONTENT_LIMITS.request.max}
        value={request}
        error={tried && requestWrong ? w("error.asked_invalid") : null}
        onChange={(event) => setRequest(event.target.value)}
      />

      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="text-text-primary mb-1 text-base font-bold">{w("cntr.format")}</legend>
        <ChoiceCard
          name="formato"
          value=""
          checked={format === null}
          onChange={() => setFormat(null)}
          title={w("cntr.format_any")}
          line={w("cntr.format_any_line")}
        />
        {FORMATS.map((one) => (
          <ChoiceCard
            key={one}
            name="formato"
            value={one}
            checked={format === one}
            disabled={one === "story" && network === "linkedin"}
            onChange={() => setFormat(one)}
            title={w(`format.${one}`)}
            line={w(`cntr.format_${one}_line`)}
          />
        ))}
      </fieldset>

      {networks.length > 1 ? (
        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="text-text-primary mb-1 text-base font-bold">{w("cntr.network")}</legend>
          {networks.map((one) => (
            <ChoiceCard
              key={one}
              name="rede"
              value={one}
              checked={network === one}
              onChange={() => chooseNetwork(one)}
              title={w(`network.${one}`)}
            />
          ))}
        </fieldset>
      ) : null}

      {areas.length > 1 ? (
        <SelectField
          name="area"
          label={w("cntr.area")}
          value={chosenArea}
          options={[
            { value: "", label: w("cntr.area_none") },
            ...areas.map((one) => ({ value: one.id, label: one.name })),
          ]}
          onChange={(event) => setChosenArea(event.target.value)}
        />
      ) : null}

      <Field
        name="dia"
        type="date"
        label={w("cntr.day")}
        hint={proposedWords ? w("cntr.day_hint", { day: proposedWords }) : w("cntr.day_none")}
        min={bounds.first}
        max={bounds.last}
        value={day}
        error={tried && dayProblem ? w(`error.${dayProblem}`) : null}
        onChange={(event) => setDay(event.target.value)}
      />
    </Drawer>
  );
}
