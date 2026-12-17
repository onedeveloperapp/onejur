"use client";

// The Conteúdo's settings (parity MK-039), for who decides for the firm: where it publishes (the Instagram or the
// LinkedIn, at least one; the YouTube kept for when OneJur makes video), how many pieces a week, who approves (any
// lawyer of the firm at the OAB, or the ones chosen) and from which areas. The first time they are the page's own card,
// "Salvar e começar" beside "Agora não"; afterwards a side panel opened by the address (?ajustes=1), whose main button
// saves and closes. Checked here as the database checks them again; nothing typed is lost: closing with a change unsaved
// asks first.
import { XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "../../../ui/button.tsx";
import { ChoiceCard } from "../../../ui/choice-card.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { SelectField } from "../../../ui/select-field.tsx";
import { ToggleChip } from "../../../ui/toggle-chip.tsx";

export interface ContentSettingsSave {
  instagram: string | null;
  linkedin: string | null;
  youtube: string | null;
  perWeek: number;
  approvers: "any_lawyer" | "listed";
  approverIds: string[];
  areaIds: string[] | null;
}

type Settled = { code: string | null };

const ADDRESS_MAX = 200;

/** An address as the database keeps it: trimmed, empty as none; one with a space or too short is a problem. */
const addressOf = (typed: string): string | null => (typed.trim() === "" ? null : typed.trim());
const addressWrong = (typed: string): boolean => {
  const value = typed.trim();
  return value !== "" && (value.length < 2 || value.length > ADDRESS_MAX || /\s/u.test(value));
};

export function ContentSettingsPanel({
  first,
  initial,
  areas,
  lawyers,
  closeHref,
  registerHref,
  save,
  decline,
  words,
}: {
  /** The first time, drawn in the page with "Agora não"; afterwards a side panel. */
  first: boolean;
  initial: ContentSettingsSave;
  areas: readonly { id: string; name: string }[];
  lawyers: readonly { user_id: string; name: string; oab: string | null }[];
  closeHref: string;
  /**
   * Where who reads registers their own OAB, opened in another tab so the form keeps what was typed: only for a partner
   * or a lawyer; OneJur asks every other lawyer in their own setup.
   */
  registerHref: string | null;
  save: (input: ContentSettingsSave) => Promise<Settled>;
  /** "Agora não", only the first time it is asked. */
  decline: (() => Promise<Settled>) | null;
  words: Record<string, string>;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  const [instagram, setInstagram] = useState(initial.instagram ?? "");
  const [linkedin, setLinkedin] = useState(initial.linkedin ?? "");
  const [youtube, setYoutube] = useState(initial.youtube ?? "");
  const [perWeek, setPerWeek] = useState(String(initial.perWeek));
  const [approvers, setApprovers] = useState(initial.approvers);
  const [approverIds, setApproverIds] = useState<string[]>(initial.approverIds);
  const [areaIds, setAreaIds] = useState<string[]>(initial.areaIds ?? areas.map((area) => area.id));
  const [tried, setTried] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pending, start] = useTransition();

  const now: ContentSettingsSave = {
    instagram: addressOf(instagram),
    linkedin: addressOf(linkedin),
    youtube: addressOf(youtube),
    perWeek: Number(perWeek),
    approvers,
    approverIds: approvers === "listed" ? approverIds : [],
    // Every area chosen is kept as all, so an area the firm adds later comes in too.
    areaIds: areaIds.length === areas.length ? null : areaIds,
  };
  const dirty = JSON.stringify(now) !== JSON.stringify({ ...initial, approverIds: initial.approverIds });
  const problem = [instagram, linkedin, youtube].some(addressWrong)
    ? "address_invalid"
    : !now.instagram && !now.linkedin
      ? "no_network"
      : approvers === "listed" && approverIds.length === 0
        ? "approvers_invalid"
        : areas.length > 0 && areaIds.length === 0
          ? "areas_invalid"
          : null;

  const leave = () => router.push(closeHref, { scroll: false });
  const close = () => {
    if (dirty && !leaving) {
      setLeaving(true);
      return;
    }
    leave();
  };

  const submit = () => {
    setTried(true);
    setSaid(null);
    if (problem) {
      setSaid(w(`error.${problem}`));
      return;
    }
    start(async () => {
      const result = await save(now).catch(() => ({ code: "failed" }));
      if (result.code) {
        setSaid(words[`error.${result.code}`] ?? w("error.failed"));
        return;
      }
      setLeaving(true);
      if (!first) leave();
      router.refresh();
    });
  };

  const notNow = () => {
    if (!decline) return;
    setSaid(null);
    start(async () => {
      const result = await decline().catch(() => ({ code: "failed" }));
      if (result.code) setSaid(words[`error.${result.code}`] ?? w("error.failed"));
      else router.refresh();
    });
  };

  const toggle = (list: string[], value: string) =>
    list.includes(value) ? list.filter((one) => one !== value) : [...list, value];

  const form: ReactNode = (
    <div className="flex flex-col gap-5">
      <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
        <legend className="text-text-primary mb-1 text-base font-bold">{w("cnts.where")}</legend>
        <Field
          name="instagram"
          label={w("cnts.instagram")}
          hint={w("cnts.address_hint")}
          autoComplete="off"
          maxLength={ADDRESS_MAX}
          value={instagram}
          error={tried && addressWrong(instagram) ? w("error.address_invalid") : null}
          onChange={(event) => setInstagram(event.target.value)}
        />
        <Field
          name="linkedin"
          label={w("cnts.linkedin")}
          autoComplete="off"
          maxLength={ADDRESS_MAX}
          value={linkedin}
          error={tried && addressWrong(linkedin) ? w("error.address_invalid") : null}
          onChange={(event) => setLinkedin(event.target.value)}
        />
        <Field
          name="youtube"
          label={w("cnts.youtube")}
          hint={w("cnts.youtube_hint")}
          autoComplete="off"
          maxLength={ADDRESS_MAX}
          value={youtube}
          error={tried && addressWrong(youtube) ? w("error.address_invalid") : null}
          onChange={(event) => setYoutube(event.target.value)}
        />
      </fieldset>

      <SelectField
        name="pecas-por-semana"
        label={w("cnts.per_week")}
        hint={w("cnts.per_week_hint")}
        value={perWeek}
        options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({
          value: String(n),
          label: n === 1 ? w("cnts.per_week_one") : w("cnts.per_week_value", { count: n }),
        }))}
        onChange={(event) => setPerWeek(event.target.value)}
      />

      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="text-text-primary mb-1 text-base font-bold">{w("cnts.approvers")}</legend>
        {lawyers.length === 0 ? (
          <p className="text-text-secondary-dark m-0 text-sm">
            {w("cnts.no_lawyer")}{" "}
            {registerHref ? (
              <a className="text-primary font-semibold" href={registerHref} target="_blank" rel="noreferrer">
                {w("cnts.no_lawyer_go")}
              </a>
            ) : null}
          </p>
        ) : null}
        <ChoiceCard
          name="quem-aprova"
          value="any_lawyer"
          checked={approvers === "any_lawyer"}
          onChange={() => setApprovers("any_lawyer")}
          title={w("cnts.any")}
          line={w("cnts.any_line")}
        />
        <ChoiceCard
          name="quem-aprova"
          value="listed"
          checked={approvers === "listed"}
          disabled={lawyers.length === 0}
          onChange={() => setApprovers("listed")}
          title={w("cnts.listed")}
          line={w("cnts.listed_line")}
        />
        {approvers === "listed" ? (
          <div className="flex flex-wrap gap-2">
            {lawyers.map((lawyer) => (
              <ToggleChip
                key={lawyer.user_id}
                name="advogado-que-aprova"
                checked={approverIds.includes(lawyer.user_id)}
                onChange={() => setApproverIds((was) => toggle(was, lawyer.user_id))}
              >
                {lawyer.oab ? w("cnts.lawyer", { name: lawyer.name, oab: lawyer.oab }) : lawyer.name}
              </ToggleChip>
            ))}
          </div>
        ) : null}
      </fieldset>

      {areas.length > 1 ? (
        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="text-text-primary mb-1 text-base font-bold">{w("cnts.areas")}</legend>
          <p className="text-text-muted m-0 text-xs">{w("cnts.areas_hint")}</p>
          <div className="flex flex-wrap gap-2">
            {areas.map((area) => (
              <ToggleChip
                key={area.id}
                name="area-do-conteudo"
                checked={areaIds.includes(area.id)}
                onChange={() => setAreaIds((was) => toggle(was, area.id))}
              >
                {area.name}
              </ToggleChip>
            ))}
          </div>
        </fieldset>
      ) : null}
    </div>
  );

  const status = said ? (
    <p role="status" className="text-text-primary flex items-center gap-2 text-sm font-semibold">
      <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
      {said}
    </p>
  ) : null;

  if (first) {
    return (
      <div className="flex flex-col gap-4">
        {form}
        {status}
        <span className="flex flex-wrap items-center gap-2">
          <Button disabled={pending} onClick={submit}>
            {w("cnts.save_first")}
          </Button>
          {decline ? (
            <Button variant="text" disabled={pending} onClick={notNow}>
              {w("cnts.not_now")}
            </Button>
          ) : null}
        </span>
      </div>
    );
  }

  return (
    <Drawer
      // Its own question before closing on what changed: the kit's is off here until the panel takes it.
      unsaved={false}
      title={w("cnts.title")}
      closeLabel={w("cnts.close")}
      closeIcon={<XIcon size={22} aria-hidden />}
      onClose={close}
      footer={
        leaving && dirty ? (
          <div className="flex flex-col gap-3" role="alert">
            <p className="text-text-primary text-sm font-semibold">{w("cnts.unsaved")}</p>
            <span className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setLeaving(false)}>
                {w("cnts.stay")}
              </Button>
              <Button size="sm" variant="outline" onClick={leave}>
                {w("cnts.leave")}
              </Button>
            </span>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {status}
            <span className="flex flex-wrap items-center gap-2">
              <Button disabled={pending} onClick={submit}>
                {w("cnts.save")}
              </Button>
              <Button variant="text" disabled={pending} onClick={close}>
                {w("cnts.cancel")}
              </Button>
            </span>
          </div>
        )
      }
    >
      {form}
    </Drawer>
  );
}
