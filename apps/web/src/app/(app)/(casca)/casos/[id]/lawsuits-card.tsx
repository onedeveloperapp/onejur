// The case's lawsuits (parity TB-016; the review of 2026-12-18): the card's head says whether a person still checks what
// OneJur planned; each lawsuit is named by its court and comarca until the filing gives it a number, with one line of
// who planned it and who checked it (OneJur's plan says it may err only while nobody checked it), what is still to check
// (where the plan could not say the domicile, the court or the comarca, or the firm asked a person to confirm it), then
// its facts in four groups: where it runs (the court with its system, named by OneJur from the court's table and
// approved or changed in place), what it asks (class and subject), the parties (each claimant with why they are there,
// the value they ask, priority and free justice; every opposing party with its CPF or CNPJ) and who signs; and "Editar
// processo", which confirms it. Shown once the case has a lawsuit. Its own read: when it fails, only this card says so.
import { formatCnj } from "@onejur/rules/cnj";
import { formatCpfCnpj } from "@onejur/fields";
import { ScalesIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import {
  casesHas as has,
  casesRefusals,
  casesWords as t,
  casesDay as day,
  readCaseLawsuits,
  type CasosKey,
  type LawsuitRecord,
} from "../../../../../domains/casos/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { StateLine, type StateTone } from "../../../../../ui/state-line.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
import { tribunaisHas, tribunaisWords, type TribunaisKey } from "../../../../../domains/tribunais/index.ts";
import { LawsuitForm, type LawsuitFormWords } from "./lawsuit-form.tsx";
import { ClassConfirm, SystemDecision, type RecordWords } from "./lawsuit-record-acts.tsx";

const STATUS_TONE: Record<LawsuitRecord["status"], Tone> = { planned: "primary", filed: "success", closed: "neutral" };

const word = (key: string): string | null => (has(key) ? t(key as CasosKey) : null);

const money = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });

function formWords(): LawsuitFormWords {
  return {
    open: t("lawsuit.edit"),
    court: t("lawsuit.court"),
    comarca: t("lawsuit.comarca"),
    unit: t("lawsuit.unit"),
    unitHint: t("lawsuit.unit_hint"),
    kind: t("lawsuit.kind"),
    kinds: [
      { value: "juizado", label: t("lawsuit.kind.juizado") },
      { value: "comum", label: t("lawsuit.kind.comum") },
    ],
    forum: t("lawsuit.forum"),
    bases: (["domicile", "event_place", "defendant_seat", "other"] as const).map((value) => ({
      value,
      label: t(`lawsuit.basis.${value}`),
    })),
    forumCity: t("lawsuit.forum_city"),
    forumUf: t("lawsuit.forum_uf"),
    forumReason: t("lawsuit.forum_reason"),
    opponentName: t("lawsuit.opponent_name"),
    opponentDoc: t("lawsuit.opponent_doc"),
    opponentDocInvalid: t("lawsuit.opponent_doc_invalid"),
    opponentN: t("lawsuit.opponent_n", { position: "{position}" }),
    opponentAdd: t("lawsuit.opponent_add"),
    opponentRemove: t("lawsuit.opponent_remove"),
    subject: t("lawsuit.subject"),
    claim: t("lawsuit.claim", { name: "{name}" }),
    claimHint: t("lawsuit.claim_hint"),
    freeJustice: t("lawsuit.free_justice"),
    lawyers: t("lawsuit.lawyers"),
    save: t("lawsuit.save"),
    saving: t("lawsuit.saving"),
    saved: t("lawsuit.saved"),
    cancel: t("lawsuit.cancel"),
    failed: t("error.failed"),
    errors: casesRefusals([
      "not_allowed",
      "not_in_visit",
      "lawsuit_not_found",
      "lawsuit_not_planned",
      "lawsuit_court",
      "lawsuit_kind",
      "lawsuit_opponent_doc",
      "lawsuit_opponent_name",
      "lawsuit_opponents",
      "lawsuit_invalid",
      "forum_place_unknown",
      "forum_reason_required",
      "forum_not_linked",
    ]),
  };
}

function recordWords(): RecordWords {
  return {
    approve: t("lawsuit.system_approve"),
    approved: t("lawsuit.system_approved_said"),
    refuse: t("lawsuit.system_refuse"),
    refuseReason: t("lawsuit.system_refuse_reason"),
    reasonHint: t("lawsuit.system_reason_hint"),
    refused: t("lawsuit.system_refused_said"),
    systemPick: t("lawsuit.system_pick"),
    systemPickNone: t("lawsuit.system_pick_none"),
    useSystem: t("lawsuit.system_use"),
    used: t("lawsuit.system_used_said"),
    change: t("lawsuit.system_change"),
    changeReason: t("lawsuit.system_change_reason"),
    className: t("lawsuit.class"),
    subject: t("lawsuit.subject"),
    confirm: t("lawsuit.class_confirm"),
    confirmed: t("lawsuit.class_confirmed_said"),
    back: t("lawsuit.record_back"),
    working: t("lawsuit.record_working"),
    failed: t("lawsuit.record_failed"),
    errors: casesRefusals([
      "lawsuit_not_found",
      "refuse_reason",
      "system_invalid",
      "class_invalid",
      "lawsuit_not_area",
      "not_allowed",
    ]),
  };
}

/** The system's name: the court's own for it, else the name the filing gives each system ("Projudi", "PJe"). */
function systemName(lawsuit: LawsuitRecord): string | null {
  if (!lawsuit.system) return null;
  if (lawsuit.system_name) return lawsuit.system_name;
  const key = `filing.system.${lawsuit.system}`;
  return tribunaisHas(key) ? tribunaisWords(key as TribunaisKey) : lawsuit.system;
}

/** Whose the system is, in a few words under its name; null while it waits for a person, said above it then. */
function systemBy(lawsuit: LawsuitRecord): string | null {
  if (lawsuit.system_by === "person") return t("lawsuit.system_by_person");
  if (!lawsuit.system_approved_at) return null;
  return lawsuit.system_alone
    ? t("lawsuit.system_by_one_alone", { court: lawsuit.court ?? "" })
    : t("lawsuit.system_by_one_approved", { court: lawsuit.court ?? "" });
}

/** A group of a lawsuit's facts under its own small title, two columns where the card is wide. */
function Group({ title, facts }: { title: string; facts: [string, ReactNode][] }) {
  const shown = facts.filter(([, value]) => value !== null && value !== "");
  if (shown.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-text-primary-dark text-sm font-bold">{title}</h3>
      <dl className="m-0 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {shown.map(([label, value]) => (
          <div key={label} className="flex flex-col">
            <dt className="text-text-muted text-xs">{label}</dt>
            <dd className="text-text-primary m-0 whitespace-pre-line">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Lawsuit({
  caseId,
  lawsuit,
  courts,
  maySign,
  canEdit,
  several,
}: {
  caseId: string;
  lawsuit: LawsuitRecord;
  courts: { value: string; label: string }[];
  maySign: { value: string; label: string }[];
  canEdit: boolean;
  /** The case has more than one lawsuit: each says its own state, the card's head their count. */
  several: boolean;
}) {
  const waits = lawsuit.status === "planned" && !lawsuit.confirmed_at;
  const forum =
    lawsuit.forum_city && lawsuit.forum_uf
      ? `${lawsuit.forum_city}/${lawsuit.forum_uf} · ${word(`lawsuit.basis.${lawsuit.forum_basis ?? "domicile"}`) ?? ""}`
      : null;
  // Every opposing party, one a line, each with its CPF or CNPJ (a lawsuit may have more than one).
  const opponents = (
    lawsuit.opponents?.length ? lawsuit.opponents : [{ name: lawsuit.opponent_name, doc: lawsuit.opponent_doc }]
  ).filter((o) => o.name);
  const system = systemName(lawsuit);
  const by = systemBy(lawsuit);
  // Before the filing a lawsuit has no number: it is named by where it runs, and says the number comes then.
  const name = lawsuit.cnj
    ? formatCnj(lawsuit.cnj)
    : [lawsuit.court, lawsuit.comarca].filter(Boolean).join(" · ") || t("lawsuit.no_number");
  // Who planned it and who checked it, in one line; OneJur's plan says it may err only while nobody checked it.
  const planned = lawsuit.confirmed_at
    ? lawsuit.origin === "plan"
      ? lawsuit.confirmed_by
        ? t("lawsuit.planned_checked_one", { name: lawsuit.confirmed_by })
        : t("lawsuit.planned_checked_one_firm")
      : lawsuit.confirmed_by
        ? t("lawsuit.planned_checked_person", { name: lawsuit.confirmed_by })
        : t("lawsuit.planned_checked_firm")
    : null;
  return (
    <li className="border-grey-100 flex flex-col gap-4 border-t pt-4 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-text-primary-dark text-base font-bold">{name}</span>
          {lawsuit.cnj ? null : <span className="text-text-muted text-sm">{t("lawsuit.number_later")}</span>}
          {several ? (
            <Chip tone={waits ? "attention" : STATUS_TONE[lawsuit.status]}>
              {waits ? t("lawsuit.to_confirm") : t(`lawsuit.status.${lawsuit.status}`)}
            </Chip>
          ) : null}
        </span>
        {lawsuit.status === "planned" && planned ? <span className="text-text-muted text-xs">{planned}</span> : null}
        {lawsuit.status !== "planned" && lawsuit.filed_on ? (
          <span className="text-text-muted text-xs">{t("lawsuit.filed_on", { day: day(lawsuit.filed_on) })}</span>
        ) : null}
      </div>
      {waits ? (
        <div className="flex flex-col gap-2">
          <StateLine
            tone="attention"
            doing={lawsuit.origin === "plan" ? t("lawsuit.planned_by_one") : t("lawsuit.planned_by_person")}
          />
          {lawsuit.to_check.length > 0 || !lawsuit.opponent_name ? (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {lawsuit.to_check.map((code) => (
                <li key={code} className="text-text-primary flex items-start gap-2 text-sm">
                  <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
                  {word(`lawsuit.check.${code}`) ?? code}
                </li>
              ))}
              {!lawsuit.opponent_name ? (
                <li className="text-text-primary flex items-start gap-2 text-sm">
                  <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
                  {t("lawsuit.no_opponent")}
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <Group
          title={t("lawsuit.group.where")}
          facts={[
            [t("lawsuit.court"), lawsuit.court_name ?? lawsuit.court],
            [
              t("lawsuit.system"),
              system ? (
                <span className="flex flex-col">
                  <span>{system}</span>
                  {by ? <span className="text-text-muted text-xs">{by}</span> : null}
                </span>
              ) : null,
            ],
            [t("lawsuit.comarca"), lawsuit.comarca],
            [
              t("lawsuit.unit"),
              lawsuit.unit
                ? `${lawsuit.unit}${lawsuit.unit_by === "platform" ? ` · ${t("lawsuit.unit_by_one")}` : ""}`
                : null,
            ],
            [t("lawsuit.forum"), forum],
            [t("lawsuit.forum_reason"), lawsuit.forum_basis !== "domicile" ? lawsuit.forum_reason : null],
          ]}
        />
        {lawsuit.system && lawsuit.status === "planned" ? (
          <div className="flex flex-col gap-2 text-sm">
            {lawsuit.system_approved_at || lawsuit.system_by === "person" ? null : (
              <StateLine
                tone="attention"
                doing={t("lawsuit.system_named", { system: system ?? "", court: lawsuit.court ?? "" })}
              />
            )}
            {lawsuit.system_refused_reason ? (
              <span className="text-text-secondary-dark">
                {t("lawsuit.system_refused", { reason: lawsuit.system_refused_reason })}
              </span>
            ) : null}
            {canEdit && (!lawsuit.system_approved_at || lawsuit.system_alone) ? (
              <SystemDecision
                caseId={caseId}
                lawsuit={lawsuit.id}
                current={lawsuit.system}
                systems={lawsuit.systems}
                approved={Boolean(lawsuit.system_approved_at)}
                words={recordWords()}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        <Group
          title={t("lawsuit.group.what")}
          facts={[
            [t("lawsuit.class"), lawsuit.class_name],
            [t("lawsuit.subject"), lawsuit.subject],
            // The class says the kind already; the kind is said alone only where no class is known yet.
            [t("lawsuit.kind"), !lawsuit.class_name && lawsuit.kind ? t(`lawsuit.kind.${lawsuit.kind}`) : null],
          ]}
        />
        {lawsuit.area_case && lawsuit.status === "planned" && !lawsuit.class_confirmed_at ? (
          <div className="flex flex-col gap-2 text-sm">
            <span className="text-text-primary">
              {lawsuit.class_name ? t("lawsuit.class_proposed") : t("lawsuit.class_waiting")}
            </span>
            {canEdit && lawsuit.class_name ? (
              <ClassConfirm
                caseId={caseId}
                lawsuit={lawsuit.id}
                className={lawsuit.class_name}
                subject={lawsuit.subject ?? ""}
                words={recordWords()}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      <Group
        title={t("lawsuit.group.parties")}
        facts={[
          [
            t("lawsuit.claimants"),
            lawsuit.claimants.length > 0 ? (
              <span className="flex flex-col gap-2">
                {lawsuit.claimants.map((claimant) => (
                  <span key={claimant.party_id} className="flex flex-col">
                    <span className="font-semibold">{claimant.name}</span>
                    <span className="text-text-secondary-dark">
                      {[
                        word(`lawsuit.reason.${claimant.reason}`),
                        claimant.priority ? t("lawsuit.priority") : null,
                        claimant.free_justice ? t("lawsuit.free_justice") : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <span className="text-text-secondary-dark">
                      {claimant.claim_cents
                        ? t("lawsuit.claim_value", { value: money(claimant.claim_cents) })
                        : t("lawsuit.no_claim")}
                    </span>
                  </span>
                ))}
              </span>
            ) : null,
          ],
          [
            opponents.length > 1 ? t("lawsuit.opponents") : t("lawsuit.opponent"),
            opponents.length > 0
              ? opponents
                  .map((o) => [o.name, o.doc ? formatCpfCnpj(o.doc) : null].filter(Boolean).join(" · "))
                  .join("\n")
              : null,
          ],
        ]}
      />
      <section className="flex flex-col gap-2">
        <h3 className="text-text-primary-dark text-sm font-bold">{t("lawsuit.lawyers")}</h3>
        {lawsuit.lawyers.length > 0 ? (
          lawsuit.lawyers.map((lawyer) => (
            <span key={lawyer.user_id} className="text-text-primary text-sm">
              {[lawyer.name, lawyer.registrations.join(", ")].filter(Boolean).join(" · ")}
            </span>
          ))
        ) : (
          <span className="text-text-primary text-sm">{t("lawsuit.no_lawyers")}</span>
        )}
      </section>
      {canEdit && lawsuit.status === "planned" ? (
        <LawsuitForm
          caseId={caseId}
          lawsuitId={lawsuit.id}
          courts={courts}
          maySign={maySign}
          startOpen={false}
          words={formWords()}
          values={{
            court: lawsuit.court,
            comarca: lawsuit.comarca ?? "",
            unit: lawsuit.unit ?? "",
            kind: lawsuit.kind,
            forumBasis: lawsuit.forum_basis ?? "domicile",
            forumCity: lawsuit.forum_basis === "domicile" ? "" : (lawsuit.forum_city ?? ""),
            forumUf: lawsuit.forum_basis === "domicile" ? "" : (lawsuit.forum_uf ?? ""),
            forumReason: lawsuit.forum_reason ?? "",
            opponents: (lawsuit.opponents?.length
              ? lawsuit.opponents
              : [{ name: lawsuit.opponent_name, doc: lawsuit.opponent_doc }]
            ).map((o) => ({ name: o.name ?? "", doc: o.doc ?? "" })),
            subject: lawsuit.subject ?? "",
            claimants: lawsuit.claimants.map((c) => ({
              partyId: c.party_id,
              name: c.name,
              claim: c.claim_cents ? (c.claim_cents / 100).toFixed(2).replace(".", ",") : "",
              freeJustice: c.free_justice,
            })),
            lawyers: lawsuit.lawyers.map((l) => l.user_id),
          }}
        />
      ) : null}
    </li>
  );
}

/** Where the lawsuits stand, for the card's head: whether a person still checks one, else the one lawsuit's state. */
function headState(lawsuits: LawsuitRecord[]): { tone: StateTone; label: string } | undefined {
  const toCheck = lawsuits.filter((l) => l.status === "planned" && !l.confirmed_at).length;
  if (toCheck > 0) {
    return {
      tone: "attention",
      label:
        lawsuits.length === 1 || toCheck === 1
          ? t("lawsuit.to_confirm")
          : t("lawsuit.to_confirm_n", { count: toCheck }),
    };
  }
  if (lawsuits.length > 1) return undefined;
  const one = lawsuits[0];
  if (!one) return undefined;
  if (one.status === "planned") return { tone: "done", label: t("lawsuit.head.checked") };
  if (one.status === "filed") return { tone: "done", label: t("lawsuit.status.filed") };
  return { tone: "info", label: t("lawsuit.status.closed") };
}

export async function LawsuitsCard({ caseId, claims }: { caseId: string; claims: Claims }) {
  const read = await readCaseLawsuits(claims, caseId).catch(() => undefined);
  if (read === undefined) return <CardFailed title={t("lawsuit.card_title")} what={t("lawsuit.card_what")} />;
  if (read === null || read.lawsuits.length === 0) return null;
  const courts = read.courts.map((c) => ({ value: c.acronym, label: `${c.acronym} · ${c.name}` }));
  const maySign = read.may_sign.map((m) => ({ value: m.user_id, label: m.name }));
  return (
    <Card id="processos">
      <CardTitle
        icon={<ScalesIcon size={22} aria-hidden />}
        hint={t("lawsuit.card_hint")}
        state={headState(read.lawsuits)}
      >
        {t("lawsuit.card_title")}
      </CardTitle>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {read.lawsuits.map((lawsuit) => (
          <Lawsuit
            key={lawsuit.id}
            caseId={caseId}
            lawsuit={lawsuit}
            courts={courts}
            maySign={maySign}
            canEdit={read.can_edit}
            several={read.lawsuits.length > 1}
          />
        ))}
      </ul>
    </Card>
  );
}
