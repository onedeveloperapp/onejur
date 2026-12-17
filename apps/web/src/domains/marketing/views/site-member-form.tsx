"use client";

// A partner's or a lawyer's own word on the firm's site (parity MK-058; /settings/atuacao): whether they appear, with
// the title they write, their photo if they want and the areas they choose. The text they authorize is drawn from what
// they chose, in front of them, and kept with their yes; saying no, or leaving, ends it at the next publication. The
// yes and the no each end in a dialog that says what follows, one line each: a consent given or taken back on their own
// name. Only they answer: a support visit reads it.
import {
  ClockIcon,
  EyeSlashIcon,
  IdentificationBadgeIcon,
  SealCheckIcon,
  SignOutIcon,
} from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { ConfirmButton } from "../../../ui/acts-menu.tsx";
import { Button } from "../../../ui/button.tsx";
import { Dialog } from "../../../ui/dialog.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { Notice } from "../../../ui/notice.tsx";
import { Switch } from "../../../ui/switch.tsx";
import type { SiteMemberCard } from "./site.ts";
import { refusalWords } from "./site-forms.tsx";

type Settled = { code: string | null };

export interface SiteMemberSave {
  appear: boolean;
  title: string | null;
  showPhoto: boolean;
  areaIds: string[];
  text: string;
}

/** The text a person authorizes, from what they chose: the words kept with their yes. */
export function memberConsent(
  words: Record<string, string>,
  chosen: { title: string; showPhoto: boolean; hasPhoto: boolean; hasBar: boolean; areas: string[] },
): string {
  const w = (key: string, values: Record<string, string> = {}) => fillTemplate(words[key] ?? "", values);
  return w("sitem.consent", {
    title: chosen.title.trim() || w("sitem.title_missing"),
    oab: chosen.hasBar ? w("sitem.consent_oab") : "",
    photo: chosen.showPhoto && chosen.hasPhoto ? w("sitem.consent_photo") : w("sitem.consent_no_photo"),
    areas: chosen.areas.length > 0 ? w("sitem.consent_areas", { areas: chosen.areas.join(", ") }) : "",
  });
}

export function SiteMemberForm({
  card,
  save,
  limits,
  words,
}: {
  card: SiteMemberCard;
  save: (input: SiteMemberSave) => Promise<Settled>;
  limits: { min: number; max: number };
  words: Record<string, string>;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  const proposedTitle = card.title ?? w(card.function === "socio" ? "sitem.title_socio" : "sitem.title_advogado");
  const [editing, setEditing] = useState(card.answer === "none");
  const [title, setTitle] = useState(proposedTitle);
  const [showPhoto, setShowPhoto] = useState(card.answer === "yes" ? card.show_photo : card.has_photo);
  const [areaIds, setAreaIds] = useState<string[]>(card.area_ids);
  const [said, setSaid] = useState<string | null>(null);
  // The outcome of a yes or a no, with the text the yes authorized, said in a dialog.
  const [outcome, setOutcome] = useState<{ appear: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (card.visit) return <Notice tone="info">{w("sitem.visit")}</Notice>;

  const areaNames = card.areas.filter((area) => areaIds.includes(area.id)).map((area) => area.name);
  const text = memberConsent(words, {
    title,
    showPhoto,
    hasPhoto: card.has_photo,
    hasBar: card.has_bar,
    areas: areaNames,
  });
  const titleWrong = title.trim().length < limits.min || title.trim().length > limits.max;

  const send = (appear: boolean) =>
    start(async () => {
      setSaid(null);
      const result = await save({
        appear,
        title: appear ? title.trim() : null,
        showPhoto: appear && showPhoto && card.has_photo,
        areaIds: appear ? areaIds : [],
        text,
      }).catch(() => ({ code: "failed" }));
      if (result.code) {
        setSaid(refusalWords(words, "sitem.", result.code));
        return;
      }
      setEditing(false);
      setOutcome({ appear, text });
    });
  const settle = () => {
    setOutcome(null);
    router.refresh();
  };
  const line = (icon: ReactNode, words: string) => (
    <li className="text-text-primary flex items-start gap-2 text-sm">
      <span className="text-primary mt-0.5 shrink-0">{icon}</span>
      <span>{words}</span>
    </li>
  );
  const dialog = (
    <Dialog
      open={outcome !== null}
      onClose={settle}
      title={outcome?.appear ? w("sitem.outcome_in_title") : w("sitem.outcome_out_title")}
      footer={<Button onClick={settle}>{w("sitem.outcome_close")}</Button>}
    >
      <span className={outcome?.appear ? "text-success flex justify-center" : "text-text-muted flex justify-center"}>
        {outcome?.appear ? <SealCheckIcon size={48} aria-hidden /> : <EyeSlashIcon size={48} aria-hidden />}
      </span>
      {outcome ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {outcome.appear ? (
            <>
              {line(<IdentificationBadgeIcon size={18} aria-hidden />, outcome.text)}
              {line(<ClockIcon size={18} aria-hidden />, w("sitem.outcome_in_when"))}
              {line(<SignOutIcon size={18} aria-hidden />, w("sitem.outcome_in_leave"))}
            </>
          ) : (
            <>
              {line(<ClockIcon size={18} aria-hidden />, w("sitem.outcome_out_when"))}
              {line(<IdentificationBadgeIcon size={18} aria-hidden />, w("sitem.outcome_out_back"))}
            </>
          )}
        </ul>
      ) : null}
    </Dialog>
  );

  if (!editing) {
    const shownAreas = card.areas.filter((area) => card.area_ids.includes(area.id)).map((area) => area.name);
    return (
      <div className="flex flex-col gap-3">
        {dialog}
        {card.answer === "yes" ? (
          <dl className="m-0 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div className="flex flex-col gap-0.5">
              <dt className="text-text-muted text-xs">{w("sitem.fact_title")}</dt>
              <dd className="text-text-primary m-0">{card.title}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-text-muted text-xs">{w("sitem.fact_photo")}</dt>
              <dd className="text-text-primary m-0">{card.show_photo ? w("sitem.yes") : w("sitem.no")}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-text-muted text-xs">{w("sitem.fact_areas")}</dt>
              <dd className="text-text-primary m-0">
                {shownAreas.length > 0 ? shownAreas.join(" · ") : w("sitem.fact_areas_none")}
              </dd>
            </div>
          </dl>
        ) : null}
        {card.answer === "yes" && !card.has_bar ? <Notice tone="warning">{w("sitem.no_oab")}</Notice> : null}
        <span className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            {card.answer === "yes" ? w("sitem.change") : w("sitem.agree")}
          </Button>
          {card.answer === "yes" ? (
            <ConfirmButton
              variant="text"
              act={{
                key: "sair-do-site",
                label: w("sitem.leave"),
                title: w("sitem.leave_title"),
                line: w("sitem.leave_line"),
                confirm: w("sitem.leave"),
                run: async () => {
                  const result = await save({ appear: false, title: null, showPhoto: false, areaIds: [], text }).catch(
                    () => ({ code: "failed" }),
                  );
                  if (!result.code) setOutcome({ appear: false, text: "" });
                  return result;
                },
              }}
              words={{
                back: w("sitem.back"),
                confirm: w("sitem.leave"),
                save: w("sitem.leave"),
                working: w("sitem.saving"),
                failed: w("error.failed"),
                errors: Object.fromEntries(
                  ["not_lawyer", "in_visit", "factor_due", "not_in_visit"].map((code) => [
                    code,
                    refusalWords(words, "sitem.", code),
                  ]),
                ),
              }}
            />
          ) : null}
        </span>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (titleWrong) {
          setSaid(w("sitem.error_title_invalid"));
          return;
        }
        send(true);
      }}
    >
      {card.answer === "none" ? <p className="text-text-primary m-0 text-sm">{w("sitem.ask_line")}</p> : null}
      <Field
        name="site-funcao"
        label={w("sitem.field_title")}
        hint={w("sitem.field_title_hint")}
        maxLength={limits.max}
        required
        value={title}
        error={said && titleWrong ? said : null}
        onChange={(event) => setTitle(event.target.value)}
      />
      {card.has_photo ? (
        <Switch
          label={w("sitem.field_photo")}
          checked={showPhoto}
          onChange={(event) => setShowPhoto(event.target.checked)}
        />
      ) : (
        <p className="text-text-secondary-dark m-0 text-sm">{w("sitem.no_photo")}</p>
      )}
      {card.areas.length > 0 ? (
        <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="text-text-primary mb-1 text-sm font-semibold">{w("sitem.field_areas")}</legend>
          {card.areas.map((area) => (
            <label key={area.id} className="text-text-primary flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-primary size-4"
                checked={areaIds.includes(area.id)}
                onChange={(event) =>
                  setAreaIds((was) => (event.target.checked ? [...was, area.id] : was.filter((one) => one !== area.id)))
                }
              />
              {area.name}
            </label>
          ))}
        </fieldset>
      ) : null}
      {!card.has_bar ? <Notice tone="warning">{w("sitem.no_oab")}</Notice> : null}
      <div className="bg-grey-50 flex flex-col gap-1 rounded-md p-3">
        <span className="text-text-muted text-xs">{w("sitem.text_title")}</span>
        <p className="text-text-primary m-0 text-sm">{text}</p>
      </div>
      {said && !titleWrong ? <Notice tone="error">{said}</Notice> : null}
      <span className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? w("sitem.saving") : card.answer === "yes" ? w("sitem.save") : w("sitem.agree")}
        </Button>
        {card.answer === "none" ? (
          <Button variant="outline" disabled={pending} onClick={() => send(false)}>
            {w("sitem.decline")}
          </Button>
        ) : (
          <Button variant="text" disabled={pending} onClick={() => setEditing(false)}>
            {w("sitem.cancel")}
          </Button>
        )}
      </span>
    </form>
  );
}
