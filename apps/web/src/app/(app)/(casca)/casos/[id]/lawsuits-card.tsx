// The case's lawsuits (parity TB-016): what OneJur planned once every claimant signed, said as OneJur's work, and what
// a person still checks first (where the plan could not say the domicile, the court or the comarca, or the firm asked a
// person to confirm the plan); each with its court and comarca, kind, forum, opposing party, subject, claimants (why
// each is there, priority, value, free justice) and lawyers; and "Editar processo", which confirms it. Shown once the
// case has a lawsuit. Its own read: when it fails, only this card says so.
import { formatCnj } from "@onejur/rules/cnj";
import { formatCpfCnpj } from "@onejur/fields";
import { ScalesIcon } from "@phosphor-icons/react/ssr";
import {
  casesHas as has,
  casesRefusals,
  casesWords as t,
  readCaseLawsuits,
  type CasosKey,
  type LawsuitRecord,
} from "../../../../../domains/casos/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import type { Tone } from "../../../../../ui/tone.ts";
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

function Lawsuit({
  caseId,
  lawsuit,
  courts,
  maySign,
  canEdit,
}: {
  caseId: string;
  lawsuit: LawsuitRecord;
  courts: { value: string; label: string }[];
  maySign: { value: string; label: string }[];
  canEdit: boolean;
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
  const facts: [string, string | null][] = [
    [t("lawsuit.court"), lawsuit.court_name ?? lawsuit.court],
    [t("lawsuit.comarca"), lawsuit.comarca],
    [
      t("lawsuit.unit"),
      lawsuit.unit ? `${lawsuit.unit}${lawsuit.unit_by === "platform" ? ` · ${t("lawsuit.unit_by_one")}` : ""}` : null,
    ],
    [t("lawsuit.class"), lawsuit.class_name],
    [t("lawsuit.kind"), lawsuit.kind ? t(`lawsuit.kind.${lawsuit.kind}`) : null],
    [t("lawsuit.forum"), forum],
    [t("lawsuit.forum_reason"), lawsuit.forum_basis !== "domicile" ? lawsuit.forum_reason : null],
    [
      opponents.length > 1 ? t("lawsuit.opponents") : t("lawsuit.opponent"),
      opponents.length > 0
        ? opponents.map((o) => [o.name, o.doc ? formatCpfCnpj(o.doc) : null].filter(Boolean).join(" · ")).join("\n")
        : null,
    ],
    [t("lawsuit.subject"), lawsuit.subject],
  ];
  return (
    <li className="border-grey-100 flex flex-col gap-3 border-t pt-4 first:border-t-0 first:pt-0">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary font-semibold">
          {lawsuit.cnj ? formatCnj(lawsuit.cnj) : t("lawsuit.no_number")}
        </span>
        <Chip tone={STATUS_TONE[lawsuit.status]}>{t(`lawsuit.status.${lawsuit.status}`)}</Chip>
        {waits ? <Chip tone="warning">{t("lawsuit.to_confirm")}</Chip> : null}
      </span>
      {lawsuit.status === "planned" ? (
        <p className="text-text-secondary-dark m-0 text-sm">
          {lawsuit.origin === "plan" ? t("lawsuit.planned_by_one") : t("lawsuit.planned_by_person")}
          {lawsuit.confirmed_by ? ` ${t("lawsuit.confirmed_by", { name: lawsuit.confirmed_by })}` : ""}
        </p>
      ) : null}
      {lawsuit.to_check.length > 0 && waits ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {lawsuit.to_check.map((code) => (
            <li key={code} className="text-text-primary flex items-start gap-2 text-sm">
              <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
              {word(`lawsuit.check.${code}`) ?? code}
            </li>
          ))}
        </ul>
      ) : null}
      {!lawsuit.opponent_name && lawsuit.status === "planned" ? (
        <p className="text-text-primary m-0 flex items-start gap-2 text-sm">
          <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
          {t("lawsuit.no_opponent")}
        </p>
      ) : null}
      <dl className="m-0 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {facts
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="flex flex-col">
              <dt className="text-text-muted text-xs">{label}</dt>
              <dd className="text-text-primary m-0 whitespace-pre-line">{value}</dd>
            </div>
          ))}
      </dl>
      {lawsuit.system && lawsuit.status === "planned" ? (
        <div className="flex flex-col gap-2 text-sm">
          <span className="text-text-primary">
            {lawsuit.system_by === "person" ? (
              t("lawsuit.system_chosen", { system: lawsuit.system_name ?? lawsuit.system })
            ) : (
              <>
                {t("lawsuit.system_named", {
                  system: lawsuit.system_name ?? lawsuit.system,
                  court: lawsuit.court ?? "",
                })}
                {lawsuit.system_approved_at
                  ? ` ${lawsuit.system_alone ? t("lawsuit.system_alone") : t("lawsuit.system_is_approved")}`
                  : ""}
              </>
            )}
          </span>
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
      {lawsuit.claimants.length > 0 ? (
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-text-muted text-xs">{t("lawsuit.claimants")}</span>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {lawsuit.claimants.map((claimant) => (
              <li key={claimant.party_id} className="flex flex-col">
                <span className="text-text-primary font-medium">{claimant.name}</span>
                <span className="text-text-secondary-dark">
                  {[
                    word(`lawsuit.reason.${claimant.reason}`),
                    claimant.priority ? t("lawsuit.priority") : null,
                    claimant.claim_cents ? money(claimant.claim_cents) : t("lawsuit.no_claim"),
                    claimant.free_justice ? t("lawsuit.free_justice") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-text-muted text-xs">{t("lawsuit.lawyers")}</span>
        {lawsuit.lawyers.length > 0 ? (
          lawsuit.lawyers.map((lawyer) => (
            <span key={lawyer.user_id} className="text-text-primary">
              {[lawyer.name, lawyer.registrations.join(", ")].filter(Boolean).join(" · ")}
            </span>
          ))
        ) : (
          <span className="text-text-primary">{t("lawsuit.no_lawyers")}</span>
        )}
      </div>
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

export async function LawsuitsCard({ caseId, claims }: { caseId: string; claims: Claims }) {
  const read = await readCaseLawsuits(claims, caseId).catch(() => undefined);
  if (read === undefined) return <CardFailed title={t("lawsuit.card_title")} what={t("lawsuit.card_what")} />;
  if (read === null || read.lawsuits.length === 0) return null;
  const courts = read.courts.map((c) => ({ value: c.acronym, label: `${c.acronym} · ${c.name}` }));
  const maySign = read.may_sign.map((m) => ({ value: m.user_id, label: m.name }));
  return (
    <Card id="processos">
      <CardTitle icon={<ScalesIcon size={22} aria-hidden />} hint={t("lawsuit.card_hint")}>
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
          />
        ))}
      </ul>
    </Card>
  );
}
