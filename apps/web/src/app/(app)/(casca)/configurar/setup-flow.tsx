"use client";

// The setups in steps (parity ID-027 to ID-029; the product rules of a setup): the firm's, for who manages the firm
// account, and each person's own. Every step keeps what was typed while another is on screen (the kit's wizard keeps
// its form mounted); "Continuar" saves the step through its act and goes on, or stays and says beside the field what
// is missing; a forward move by the list and "Continuar depois" save what is complete first. Nothing here leads away
// from the setup: an invitation is made and its link copied in place, and who signs is chosen in the step that asks.
import type { FirmProfile, ProfileExample } from "@onejur/rules/personality";
import { statesWithoutRegistration } from "@onejur/rules/state-count";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "../../../../ui/button.tsx";
import { ChoiceCard } from "../../../../ui/choice-card.tsx";
import { Field } from "../../../../ui/field.tsx";
import { fillTemplate } from "../../../../ui/fill-template.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { PhoneField } from "../../../../ui/phone-field.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { SetupWizard, type WizardStep } from "../../../../ui/setup-wizard.tsx";
import { StateLine } from "../../../../ui/state-line.tsx";
import { Switch } from "../../../../ui/switch.tsx";
import { ToggleChip } from "../../../../ui/toggle-chip.tsx";
import { FilingFields, riskParts, type FilingFieldsData } from "../protocolo/filing-fields.tsx";
import { automated } from "../protocolo/filing-risk.tsx";
import { commonWay, shownWay, type Way } from "../protocolo/ways.ts";
import { connectSignatureAction, type SignatureState } from "../settings/conexoes/actions.ts";
import { FRESH_SIGNATURE, SignatureInStep } from "../settings/conexoes/signature-form.tsx";
import { BrandCard, type BrandData } from "../settings/escritorio/brand-card.tsx";
import { confirmLetterheadAction } from "../settings/escritorio/letterhead-actions.ts";
import { LetterheadCard, type LetterheadData } from "../settings/escritorio/letterhead-card.tsx";
import {
  OFFICE_FIELD_OF,
  OfficeFields,
  type OfficeField,
  type OfficeReadGroup,
  type OfficeValues,
} from "../settings/escritorio/office-fields.tsx";
import {
  answerSetupAction,
  approvePersonalityAction,
  askFirmXrayAction,
  askPersonalityAction,
  inviteStepAction,
  saveOfficeStepAction,
  saveFilingStepAction,
  saveOperationAction,
  savePersonalityAction,
  saveTeamAction,
  saveYouAction,
  type StepState,
} from "./actions.ts";
import {
  draftOf,
  ProfileEditor,
  profileChanged,
  profileFrom,
  profileProblems,
  type ProfileDraft,
} from "./setup-profile.tsx";
import { feeTermsAction } from "../financeiro/configuracao/dinheiro-actions.ts";
import { FeesInStep, feesChanged } from "./setup-fees.tsx";
import type { SetupFeesData } from "./setup-fees-shape.ts";
import { useScriptsStep, type ScriptsData } from "./setup-scripts.tsx";
import { setupKeys, type SetupStepKey } from "./setup-steps.ts";
import type { SetupWord, SetupWords } from "./setup-words.ts";

export interface SetupData {
  kind: "firm" | "person";
  start: SetupStepKey;
  done: Record<SetupStepKey, boolean>;
  me: {
    id: string;
    lawyer: boolean;
    /** Chooses who signs: a partner or who manages the firm account. */
    decides: boolean;
    whatsapp: string | null;
    registrations: { uf: string; number: string }[];
    signs: boolean;
  };
  office: OfficeValues;
  /** What OneJur read of the firm in its papers and nobody confirmed yet. */
  officeRead: OfficeReadGroup[];
  /** The firm's logo and colour, given in the step "O escritório" (offered, never owed). */
  brand: BrandData;
  /** The firm's letterhead, in the same step (offered, never owed); a copy ready is confirmed by the step's primary. */
  letterhead: LetterheadData;
  operation: {
    states: string[];
    /** The states came from the registrations and the office, not from an answer. */
    suggested: boolean;
    /** The states where some lawyer of the firm is registered at the bar, to warn of the others. */
    barUfs: string[];
    channels: string[];
    monthlyCases: string | null;
    hoursFrom: string;
    hoursTo: string;
    saturdays: boolean;
    previousSystem: string | null;
    keepsFinance: boolean | null;
  };
  areas: {
    offered: { key: string; name: string }[];
    chosen: string[];
    /** The contracted modules' areas: chosen, and never taken off here. */
    fixed: string[];
    own: string[];
    max: number | null;
    /** What OneJur read of the DJEN to propose the areas (TB-035); null once the firm chose its own. */
    xray: {
      state: "none" | "reading" | "read" | "failed";
      lawsuits: number;
      proposal: { area: string; lawsuits: number; proposed: boolean }[];
    } | null;
  };
  team: {
    worksAlone: boolean | null;
    controladoria: boolean | null;
    /** The others who advocate with a registration: who decides chooses whether each signs. */
    lawyers: { id: string; name: string; signs: boolean }[];
    people: string[];
    open: string[];
  };
  profile: {
    state: "writing" | "draft" | "approved" | "failed" | "waits_operation";
    /** The version on screen: the draft to approve, else the approved one. */
    shown: {
      id: string;
      draft: boolean;
      profile: FirmProfile;
      examples: ProfileExample[];
      /** The day the shown version was approved, said as the screen says a day. */
      approvedDay: string | null;
    } | null;
    /** The last writing asked failed. */
    failed: boolean;
    /** OneJur read the firm's site already: the field is not offered again. */
    siteRead: boolean;
  };
  scripts: ScriptsData;
  /** The step "Como o escritório protocola" / "Como você protocola" (parity TB-110). */
  filing: FilingFieldsData;
  /** The step "Assinatura": the account the cases use, and whether the stand-in is offered; null when unread. */
  signature: { inUse: string | null; simulator: boolean } | null;
  /** The firm's fees for every case, asked beside the contract when the firm keeps its books in OneJur. */
  fees: SetupFeesData | null;
  /**
   * The step "Protocolo" also asks a lawyer's CPF once (a cloud certificate is checked against it), shown masked once
   * given; and, of who decides for the firm, which of a lawyer's acts OneJur does alone (auto) or a lawyer decides.
   */
  lawyerFiling: {
    cpf: string | null;
    askCpf: boolean;
    acts: { key: string; title: string; auto: boolean }[];
  };
  ufs: string[];
  functions: { value: string; label: string }[];
}

const CHANNELS = ["indicacao", "anuncio", "agencia", "carteira", "outro"] as const;
const MONTHLY = ["ate_20", "ate_100", "ate_500", "mais_500"] as const;
const SYSTEMS = ["nenhum", "astrea", "advbox", "projuris", "planilha", "outro"] as const;

/** "RJ", "RJ e SP", "RJ, SP e MG". */
function listed(items: string[], and: string): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`;
}

function text(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function yesNo(data: FormData, name: string): boolean | null {
  const value = data.get(name);
  return value === "sim" ? true : value === "nao" ? false : null;
}

/** A refusal said beside its field, the general words when the code has none of its own. */
function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="text-text-primary flex items-center gap-1.5 text-sm">
      <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
      {message}
    </p>
  );
}

function Legend({ children }: { children: string }) {
  return <legend className="text-text-primary mb-2 text-base font-bold">{children}</legend>;
}

function YesNo({ name, label, value, w }: { name: string; label: string; value: boolean | null; w: Say }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-text-primary mb-1 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        <ChoiceRadio name={name} value="sim" checked={value === true} label={w("setup.yes")} />
        <ChoiceRadio name={name} value="nao" checked={value === false} label={w("setup.no")} />
      </div>
    </fieldset>
  );
}

function ChoiceRadio({
  name,
  value,
  checked,
  label,
}: {
  name: string;
  value: string;
  checked: boolean;
  label: string;
}) {
  return (
    <label className="border-grey-200 bg-background-paper text-text-primary has-[:checked]:border-primary has-[:checked]:bg-primary-tint has-[:focus-visible]:outline-primary inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-semibold has-[:focus-visible]:outline-2">
      <input type="radio" name={name} value={value} defaultChecked={checked} className="accent-primary size-4" />
      {label}
    </label>
  );
}

type Say = (key: SetupWord, values?: Readonly<Record<string, string | number>>) => string;

export function SetupFlow({
  data,
  words,
  channel,
  papers,
}: {
  data: SetupData;
  words: SetupWords;
  /** The step "Canais": Conexões' own WhatsApp card, drawn by the server. */
  channel: ReactNode;
  /** The step "Assinatura": the papers the client signs and the library's panel to send the firm's, drawn by the server. */
  papers: ReactNode;
}) {
  const router = useRouter();
  const w: Say = (key, values) => (values ? fillTemplate(words.say[key], values) : words.say[key]);
  const firm = data.kind === "firm";
  const keys = setupKeys(data.kind, data.me.lawyer);
  const ends = (key: SetupStepKey) => keys[keys.length - 1] === key;
  const [index, setIndex] = useState(() => Math.max(0, keys.indexOf(data.start)));
  const [refusals, setRefusals] = useState<Partial<Record<SetupStepKey, StepState>>>({});
  const [savedWhatsapp, setSavedWhatsapp] = useState(false);

  // Step "Você": whether the person signs, when they choose it. A firm where nobody signs yet proposes its lawyer who
  // decides for it, the switch on; untouched, it is saved only once the person has a registration at the bar.
  const asksSigns = data.me.lawyer && data.me.decides;
  const proposeSigns = asksSigns && !data.me.signs && !data.team.lawyers.some((lawyer) => lawyer.signs);
  const [signs, setSigns] = useState(data.me.signs || proposeSigns);
  const [signsTouched, setSignsTouched] = useState(false);

  // Step "Como trabalha": the firm's own areas, and one typed and not yet included.
  const [own, setOwn] = useState<string[]>(data.areas.own);
  const [ownDraft, setOwnDraft] = useState("");
  // The states follow what the page reads (the registrations and the office saved in the steps before, then the
  // answer) until the person changes one; from then on they are the person's.
  const [states, setStates] = useState<string[] | null>(null);
  const shownStates = states ?? data.operation.states;
  const toggleState = (uf: string, on: boolean) =>
    setStates(on ? [...new Set([...shownStates, uf])] : shownStates.filter((item) => item !== uf));
  // The areas and the channels as chosen on screen, from the saved answer (and the areas OneJur proposed from the
  // firm's lawsuits) until the person changes one. "Todos" of each group chooses every option and shuts the others;
  // taken off, it gives back what was chosen before it.
  const offeredAreas = data.areas.offered.filter((area) => !data.areas.fixed.includes(area.key)).map((a) => a.key);
  const [areaPick, setAreaPick] = useState<string[] | null>(null);
  const shownAreas =
    areaPick ??
    offeredAreas.filter(
      (key) =>
        data.areas.chosen.includes(key) ||
        Boolean(data.areas.xray?.proposal.some((item) => item.area === key && item.proposed)),
    );
  const [channelPick, setChannelPick] = useState<string[] | null>(null);
  const shownChannels = channelPick ?? data.operation.channels;
  const [beforeAll, setBeforeAll] = useState<{ areas?: string[]; states?: string[]; channels?: string[] }>({});
  const allAreas = offeredAreas.length > 0 && offeredAreas.every((key) => shownAreas.includes(key));
  const allStates = data.ufs.every((uf) => shownStates.includes(uf));
  // The states marked where no lawyer of the firm is registered at the bar (the five-causes rule), said as they change.
  const unregistered = statesWithoutRegistration({ states: shownStates, registeredUfs: data.operation.barUfs });
  const allChannels = CHANNELS.every((channel) => shownChannels.includes(channel));
  // "Todas as áreas" only where the firm's plan holds them all.
  const allAreasFit = data.areas.max === null || data.areas.max >= data.areas.offered.length + own.length;
  const toggleIn = (list: readonly string[], item: string, on: boolean) =>
    on ? [...new Set([...list, item])] : list.filter((value) => value !== item);

  // Step "Equipe": the answer that opens the rest, and an invitation made in place.
  const [worksAlone, setWorksAlone] = useState<boolean | null>(data.team.worksAlone);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteFunction, setInviteFunction] = useState("");
  const [invited, setInvited] = useState<{ email: string; link: string | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const [inviting, startInviting] = useTransition();

  // Step "Perfil": the profile as the person writes over it, kept for the version it was written over (a version
  // OneJur writes again starts from its own text), and the firm's site, while OneJur has not read it.
  const shownProfile = data.profile.shown;
  const [profileEdit, setProfileEdit] = useState<{ version: string; draft: ProfileDraft } | null>(null);
  const profileDraft =
    shownProfile && profileEdit?.version === shownProfile.id
      ? profileEdit.draft
      : shownProfile
        ? draftOf(shownProfile.profile)
        : null;
  const editable = shownProfile !== null && data.profile.state !== "writing";
  const profileDirty = editable && profileDraft !== null && profileChanged(shownProfile.profile, profileDraft);
  const profileFound = profileDirty && profileDraft ? profileProblems(profileDraft, w) : {};
  const [siteOpen, setSiteOpen] = useState(false);
  const [site, setSite] = useState("");
  const [retrying, startRetrying] = useTransition();
  const [reading, startReading] = useTransition();
  const toApprove = data.profile.state === "draft" && shownProfile?.draft ? shownProfile.id : null;

  const hasWhatsapp = data.me.whatsapp !== null || savedWhatsapp;
  const messageOf = (state: StepState | undefined) => (state?.code ? (words.errors[state.code] ?? words.failed) : null);
  const refusalAt = (step: SetupStepKey, field: string | null) => {
    const state = refusals[step];
    return state?.code && state.field === field ? messageOf(state) : null;
  };
  const settle = (step: SetupStepKey, state: StepState): boolean => {
    setRefusals((current) => ({ ...current, [step]: state.code ? state : undefined }));
    if (state.code) return false;
    router.refresh();
    return true;
  };
  const refuse = (step: SetupStepKey, code: string, field: string | null) => settle(step, { code, field }) && false;

  // Step "Você".
  const saveYou = async (form: HTMLFormElement, leaving: boolean): Promise<boolean> => {
    const sent = new FormData(form);
    const whatsapp = text(sent, "whatsapp");
    const oabUf = text(sent, "oabUf");
    const oabNumber = text(sent, "oabNumber");
    if (leaving && !whatsapp && !oabUf && !oabNumber) return true;
    const registered = data.me.registrations.length > 0 || (oabUf !== "" && oabNumber !== "");
    // The proposal, untouched, waits for the registration instead of refusing the step.
    const wanted = !signsTouched && proposeSigns && !registered ? data.me.signs : signs;
    if (asksSigns && wanted && !registered) return refuse("voce", "signs_needs_oab", "signs");
    const state = await saveYouAction({
      whatsapp,
      oabUf,
      oabNumber,
      me: asksSigns && wanted !== data.me.signs ? data.me.id : null,
      signs: asksSigns && wanted !== data.me.signs ? wanted : null,
    });
    if (!state.code || ["oabUf", "oabNumber", "signs"].includes(state.field ?? "")) setSavedWhatsapp(true);
    return settle("voce", state);
  };

  // Step "O escritório": the primary also confirms the letterhead OneJur copied, while its switch says so; leaving by
  // the list saves the office and leaves the paper to be confirmed.
  const [useLetterhead, setUseLetterhead] = useState(true);
  const letterheadToConfirm =
    data.letterhead.canEdit && data.letterhead.state === "ready" && !data.letterhead.confirmed && useLetterhead;
  const saveOffice = async (form: HTMLFormElement): Promise<boolean> =>
    settle("escritorio", await saveOfficeStepAction(new FormData(form)));
  const goOnFromOffice = async (form: HTMLFormElement): Promise<boolean> => {
    if (!(await saveOffice(form))) return false;
    if (!letterheadToConfirm) return true;
    const confirmed = await confirmLetterheadAction();
    return settle("escritorio", confirmed.ok ? { code: null, field: null } : { code: confirmed.code, field: null });
  };

  // Step "Como trabalha".
  const saveOperation = async (form: HTMLFormElement, leaving: boolean): Promise<boolean> => {
    const sent = new FormData(form);
    const lawAreas = [...new Set([...data.areas.fixed, ...shownAreas])];
    const proposedKeys = new Set(data.areas.xray?.proposal.filter((item) => item.proposed).map((item) => item.area));
    const owned = [...own, ...(ownDraft.trim() ? [ownDraft.trim()] : [])];
    if (lawAreas.length + owned.length === 0) return leaving ? true : refuse("operacao", "no_areas", "areas");
    const hoursFrom = text(sent, "hoursFrom");
    const hoursTo = text(sent, "hoursTo");
    if (Boolean(hoursFrom) !== Boolean(hoursTo)) return refuse("operacao", "hours_both", "hours");
    if (hoursFrom && hoursFrom >= hoursTo) return refuse("operacao", "hours_order", "hours");
    const state = await saveOperationAction({
      states: shownStates,
      channels: shownChannels,
      monthlyCases: text(sent, "monthly") || null,
      hoursFrom: hoursFrom || null,
      hoursTo: hoursTo || null,
      saturdays: sent.get("saturdays") === "on",
      previousSystem: text(sent, "system") || null,
      keepsFinance: yesNo(sent, "finance"),
      areas: [
        ...lawAreas.map((lawArea) => ({ lawArea, name: null, xray: proposedKeys.has(lawArea) })),
        ...owned.map((name) => ({ lawArea: null, name })),
      ],
    });
    if (!state.code) {
      setOwn(owned);
      setOwnDraft("");
    }
    return settle("operacao", state);
  };

  // Step "Equipe".
  const sendInvite = async (): Promise<boolean> => {
    if (!inviteFunction) return refuse("equipe", "function_required", "invite");
    const made = await inviteStepAction({ email: inviteEmail, function: inviteFunction });
    if (made.code) return settle("equipe", made);
    setInvited({ email: made.email ?? inviteEmail, link: made.link });
    setCopied(false);
    setInviteEmail("");
    return settle("equipe", made);
  };
  const saveTeam = async (form: HTMLFormElement, leaving: boolean): Promise<boolean> => {
    if (worksAlone === null) return leaving ? true : refuse("equipe", "team_choose", "team");
    if (inviteEmail.trim() && !(await sendInvite())) return false;
    const sent = new FormData(form);
    const chosen = new Set(sent.getAll("signer").map(String));
    const signers = data.team.lawyers
      .filter((lawyer) => chosen.has(lawyer.id) !== lawyer.signs)
      .map((lawyer) => ({ person: lawyer.id, signs: chosen.has(lawyer.id) }));
    return settle("equipe", await saveTeamAction({ worksAlone, controladoria: yesNo(sent, "controladoria"), signers }));
  };

  // Step "Perfil": the primary keeps the profile as the person left it (written over, it is the firm's at once; as
  // OneJur wrote it, the draft is approved) and goes on; leaving keeps what is typed with the flow and saves nothing,
  // since keeping it is the firm's approval. Asking sends the site, and the step shows OneJur at work.
  const askProfile = async (withSite: boolean): Promise<boolean> => {
    const state = await askPersonalityAction({ change: null, site: withSite ? site.trim() || null : null });
    if (!settle("perfil", state)) return false;
    setSiteOpen(false);
    setSite("");
    return true;
  };
  const saveProfile = async (leaving: boolean): Promise<boolean> => {
    if (leaving) return true;
    if (profileDirty && shownProfile && profileDraft) {
      if (Object.keys(profileFound).length > 0) return refuse("perfil", "profile_marked", "marked");
      return settle(
        "perfil",
        await savePersonalityAction(shownProfile.id, profileFrom(shownProfile.profile, profileDraft)),
      );
    }
    if (toApprove && !settle("perfil", await approvePersonalityAction(toApprove))) return false;
    return true;
  };

  // Step "Assinatura": what the last try to connect came to, kept here so the step's button and its "Continuar" agree.
  const [signature, setSignature] = useState<SignatureState>(FRESH_SIGNATURE);
  const [connecting, startConnecting] = useTransition();
  const connectSignature = async (form: HTMLFormElement): Promise<boolean> => {
    const state = await connectSignatureAction(FRESH_SIGNATURE, new FormData(form)).catch((): SignatureState => ({
      code: "failed",
      saved: false,
      safes: null,
    }));
    setSignature(state.code === "signature_choose_safe" ? state : { ...state, safes: state.safes ?? signature.safes });
    if (state.saved) router.refresh();
    return state.saved;
  };
  // The same step's fees: saved by "Continuar" only when the fields say other values than the ones in force; a refusal
  // is said beside its field and keeps the person here.
  const [feesError, setFeesError] = useState<{ field: string; text: string } | null>(null);
  const saveFees = async (form: HTMLFormElement): Promise<boolean> => {
    const fees = data.fees;
    const fields = new FormData(form);
    if (!fees || !feesChanged(fields, fees)) return true;
    const outcome = await feeTermsAction({ code: null, field: null, done: false }, fields).catch(() => null);
    if (!outcome) {
      setFeesError({ field: "entry_cents", text: words.fees.failed });
      return false;
    }
    if (!outcome.done) {
      const field = outcome.field ?? "entry_cents";
      const said = words.fees.errors[outcome.field ?? ""] ?? words.fees.errors[outcome.code ?? ""];
      setFeesError({ field, text: said ?? words.fees.failed });
      return false;
    }
    setFeesError(null);
    router.refresh();
    return true;
  };

  // Step "Protocolo": the firm's ways as chosen on screen (none but by hand before a choice), the person's way for every
  // system and the way in each system they changed alone; one press saves the firm's first, then each way changed or
  // never said. Choosing the way for every system again drops what was chosen for one system alone. An automated way
  // turned on goes with the person aware of the risk (parity TB-087): going on without the box ticked is refused beside
  // it; leaving the step saves the rest, and what needs the box waits on screen.
  const filing = data.filing;
  const [firmDraft, setFirmDraft] = useState<Way[]>(() =>
    filing.firmDecided ? filing.firmWays : (["hand"] satisfies Way[]),
  );
  const [firmTouched, setFirmTouched] = useState(false);
  const [wayDrafts, setWayDrafts] = useState<Record<string, Way>>({});
  const [commonDraft, setCommonDraft] = useState<Way | null>(null);
  const [filingAware, setFilingAware] = useState(false);
  const common = { way: commonDraft ?? commonWay(filing.systems), changed: commonDraft !== null };
  const saveFiling = async (leaving: boolean, form: HTMLFormElement): Promise<boolean> => {
    if (!filing.read) return true;
    const sent = new FormData(form);
    const cpf = data.lawyerFiling.askCpf ? text(sent, "cpf") || null : null;
    const acts = data.lawyerFiling.acts.flatMap((act) => {
      const auto = sent.get(`act_${act.key}`) === "on";
      return auto === act.auto ? [] : [{ decision: act.key, mode: auto ? ("auto" as const) : ("approval" as const) }];
    });
    const firmWays = filing.firmForm ? firmDraft : filing.firmWays;
    const shown = filing.systems.map((system) => shownWay(system, wayDrafts[system.key], firmWays, common));
    const parts = riskParts(filing, firmDraft, shown);
    const unaware = parts.length > 0 && !filingAware;
    if (unaware && !leaving) return refuse("protocolo", "filing_risk_unaware", "aware");
    const sendFirm =
      filing.firmForm && (firmTouched || (!leaving && !filing.firmDecided)) && !(unaware && parts.includes("firm"));
    const ways = filing.lawyer
      ? filing.systems
          .map((system, at) => ({ system, way: shown[at] ?? "hand" }))
          .filter(({ system, way }) =>
            leaving
              ? (wayDrafts[system.key] !== undefined || common.changed) && way !== system.chosen
              : way !== system.chosen,
          )
          .filter(({ system, way }) => !(unaware && automated(way) && way !== system.chosen))
          .map(({ system, way }) => ({ key: system.key, court: system.court, system: system.system, way }))
      : [];
    if (!sendFirm && ways.length === 0 && !cpf && acts.length === 0) return true;
    const state = await saveFilingStepAction({
      firmWays: sendFirm ? firmDraft : null,
      ways,
      cpf,
      acts,
      aware: parts.length > 0 && filingAware,
    });
    if (!settle("protocolo", state)) return false;
    // What was chosen stays on screen as it is now saved; the page read again brings it as the saved one. A way turned
    // on later asks the risk again.
    setFirmTouched(false);
    setFilingAware(false);
    return true;
  };
  const filingMessage = (code: string) => words.filing.queue.errors[code] ?? words.errors[code] ?? words.failed;
  const filingRefusal = (field: string) => {
    const state = refusals.protocolo;
    return state?.code && state.field === field ? filingMessage(state.code) : null;
  };

  // The end of the setup, run by the last step's own press right after its save: it is told whether the WhatsApp is
  // in place by that save, never by the screen as it was when the press began.
  const finish = async (whatsapp: boolean): Promise<boolean> => {
    if (!whatsapp) {
      setIndex(keys.indexOf("voce"));
      return refuse("voce", "whatsapp_required", "whatsapp");
    }
    const state = await answerSetupAction(data.kind);
    if (state.code) {
      setRefusals((current) => ({ ...current, [keys[keys.length - 1] as SetupStepKey]: state }));
      return false;
    }
    router.push("/inicio");
    return true;
  };

  const ufOptions = data.ufs.map((uf) => ({ value: uf, label: uf }));
  const general = (step: SetupStepKey) => {
    const state = refusals[step];
    if (!state?.code || state.field) return null;
    if (step === "escritorio" && OFFICE_FIELD_OF[state.code]) return null;
    return <Notice tone="error">{messageOf(state)}</Notice>;
  };
  const officeError = (field: OfficeField) => {
    const state = refusals.escritorio;
    return state?.code && OFFICE_FIELD_OF[state.code] === field ? messageOf(state) : null;
  };
  // A refusal the island said itself (signs_needs_oab, hours_order) has its words in the step's own catalog.
  const localWords: Record<string, SetupWord> = {
    signs_needs_oab: "setup.signs_needs_oab",
    hours_order: "setup.hours_order",
    hours_both: "setup.hours_both",
    team_choose: "setup.team_choose",
    function_required: "setup.invite_function",
    profile_marked: "setup.profile_problems",
  };
  const said = (step: SetupStepKey, field: string) => {
    const state = refusals[step];
    if (!state?.code || state.field !== field) return null;
    const local = localWords[state.code];
    return local ? w(local) : refusalAt(step, field);
  };

  // Step "Roteiros": its typed state lives here, with the flow's.
  const scripts = useScriptsStep({
    data: data.scripts,
    w,
    settle: (state) => settle("roteiros", state),
    said: (field) => said("roteiros", field),
    refusal: (code) => words.errors[code] ?? words.failed,
  });

  const stepOf: Record<SetupStepKey, WizardStep> = {
    seguranca: {
      key: "seguranca",
      label: w("setup.step.seguranca"),
      title: w("setup.security_title"),
      hint: w("setup.security_hint"),
      done: true,
      content: <p className="text-text-secondary-dark text-sm">{w("setup.security_line")}</p>,
    },
    voce: {
      key: "voce",
      label: w("setup.step.voce"),
      title: data.me.lawyer ? w("setup.you_title_lawyer") : w("setup.you_title"),
      hint: w("setup.you_hint"),
      done: data.done.voce,
      busyLabel: w("setup.working"),
      // A successful save of this step put the WhatsApp in place: when it is the last step, it ends the setup.
      onPrimary: async (form) => (await saveYou(form, false)) && (ends("voce") ? finish(true) : true),
      onLeave: (form) => saveYou(form, true),
      content: (
        <>
          <PhoneField
            name="whatsapp"
            label={w("profile.whatsapp_field")}
            hint={w("setup.whatsapp_hint")}
            defaultValue={data.me.whatsapp}
            required
            error={said("voce", "whatsapp")}
          />
          {data.me.lawyer ? (
            <fieldset className="flex flex-col gap-3">
              <Legend>{w("setup.oab_legend")}</Legend>
              {data.me.registrations.length > 0 ? (
                <>
                  {data.me.registrations.map((registration) => (
                    <p key={`${registration.uf}${registration.number}`} className="text-text-primary text-sm">
                      {w("setup.oab_have", registration)}
                    </p>
                  ))}
                  <p className="text-text-muted text-sm">{w("setup.oab_more")}</p>
                </>
              ) : (
                <>
                  <p className="text-text-secondary-dark text-sm">{w("setup.oab_lead")}</p>
                  <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
                    <SelectField
                      name="oabUf"
                      label={w("practice.field_uf")}
                      options={ufOptions}
                      placeholder={w("settings.choose")}
                      error={said("voce", "oabUf")}
                    />
                    <Field
                      name="oabNumber"
                      label={w("practice.field_number")}
                      autoComplete="off"
                      maxLength={20}
                      error={said("voce", "oabNumber")}
                    />
                  </div>
                </>
              )}
              {asksSigns ? (
                <Switch
                  label={w("setup.signs")}
                  hint={w("setup.signs_hint")}
                  checked={signs}
                  onChange={(event) => {
                    setSignsTouched(true);
                    setSigns(event.target.checked);
                  }}
                  error={said("voce", "signs")}
                />
              ) : (
                <p className="text-text-muted text-sm">{w("setup.signs_chosen_by")}</p>
              )}
            </fieldset>
          ) : null}
          {general("voce")}
        </>
      ),
    },
    escritorio: {
      key: "escritorio",
      label: w("setup.step.escritorio"),
      title: w("setup.office_title"),
      hint: w("setup.office_hint"),
      done: data.done.escritorio,
      primaryLabel: letterheadToConfirm ? w("setup.office_use_letterhead") : undefined,
      busyLabel: w("setup.working"),
      onPrimary: goOnFromOffice,
      onLeave: saveOffice,
      content: (
        <>
          <LetterheadCard
            data={data.letterhead}
            words={words.letterhead}
            framed={false}
            decide={{ on: useLetterhead, set: setUseLetterhead }}
          />
          <OfficeFields
            values={data.office}
            read={data.officeRead}
            ufs={ufOptions}
            words={words.office}
            errorAt={officeError}
          />
          <BrandCard data={data.brand} words={words.brand} firmName={data.office.name} framed={false} />
          {general("escritorio")}
        </>
      ),
    },
    operacao: {
      key: "operacao",
      label: w("setup.step.operacao"),
      title: w("setup.operation_title"),
      hint: w("setup.operation_hint"),
      done: data.done.operacao,
      busyLabel: w("setup.working"),
      onPrimary: (form) => saveOperation(form, false),
      onLeave: (form) => saveOperation(form, true),
      content: (
        <>
          <fieldset className="flex flex-col gap-3">
            <Legend>{w("setup.areas_legend")}</Legend>
            <p className="text-text-secondary-dark text-sm">{w("setup.areas_lead")}</p>
            <XrayLine xray={data.areas.xray} canAsk={data.me.registrations.length > 0} w={w} />
            <div className="flex flex-wrap gap-2">
              {allAreasFit && offeredAreas.length > 1 ? (
                <ToggleChip
                  name="areas_all"
                  checked={allAreas}
                  onChange={(event) => {
                    if (event.target.checked) {
                      setBeforeAll((current) => ({ ...current, areas: shownAreas }));
                      setAreaPick(offeredAreas);
                    } else setAreaPick(beforeAll.areas ?? []);
                  }}
                >
                  {w("setup.areas_all")}
                </ToggleChip>
              ) : null}
              {data.areas.offered.map((area) =>
                data.areas.fixed.includes(area.key) ? (
                  <ToggleChip key={area.key} name="fixed" value={area.key} checked disabled readOnly>
                    {area.name} · {w("setup.area_module")}
                  </ToggleChip>
                ) : (
                  <ToggleChip
                    key={area.key}
                    name="area"
                    value={area.key}
                    checked={shownAreas.includes(area.key)}
                    disabled={allAreas && allAreasFit}
                    onChange={(event) => setAreaPick(toggleIn(shownAreas, area.key, event.target.checked))}
                  >
                    {area.name}
                    {proposalCount(data.areas.xray, area.key)
                      ? ` · ${w("setup.xray_lawsuits", { count: proposalCount(data.areas.xray, area.key) })}`
                      : ""}
                  </ToggleChip>
                ),
              )}
              {own.map((name) => (
                <span
                  key={name}
                  className="border-primary bg-primary-tint text-text-primary inline-flex h-9 items-center gap-1 rounded-full border pr-1 pl-3.5 text-sm font-semibold"
                >
                  {name}
                  <button
                    type="button"
                    aria-label={w("setup.area_remove", { area: name })}
                    onClick={() => setOwn(own.filter((item) => item !== name))}
                    className="text-text-muted hover:text-text-primary hover:bg-grey-50 inline-flex size-7 items-center justify-center rounded-full"
                  >
                    <span aria-hidden>×</span>
                  </button>
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <Field
                name="ownArea"
                label={w("setup.area_own")}
                hint={w("setup.area_own_hint")}
                value={ownDraft}
                onChange={(event) => setOwnDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  const name = ownDraft.trim();
                  if (name && !own.includes(name)) setOwn([...own, name]);
                  setOwnDraft("");
                }}
                maxLength={80}
                className="min-w-0 flex-1"
              />
              <Button
                variant="outline"
                className="mb-6"
                disabled={!ownDraft.trim()}
                onClick={() => {
                  const name = ownDraft.trim();
                  if (name && !own.includes(name)) setOwn([...own, name]);
                  setOwnDraft("");
                }}
              >
                {w("setup.area_add")}
              </Button>
            </div>
            {data.areas.max !== null ? (
              <p className="text-text-muted text-sm">{w("setup.areas_max", { max: data.areas.max })}</p>
            ) : null}
            <FieldError message={said("operacao", "areas")} />
          </fieldset>
          <fieldset className="flex flex-col gap-4">
            <Legend>{w("setup.where_legend")}</Legend>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-text-primary mb-1 text-sm font-semibold">{w("setup.states")}</legend>
              {data.operation.suggested && states === null ? (
                <p className="text-text-muted text-sm">{w("setup.states_from_oab")}</p>
              ) : null}
              <div className="flex flex-wrap gap-1.5">
                <ToggleChip
                  name="states_all"
                  checked={allStates}
                  onChange={(event) => {
                    if (event.target.checked) {
                      setBeforeAll((current) => ({ ...current, states: shownStates }));
                      setStates([...data.ufs]);
                    } else setStates(beforeAll.states ?? []);
                  }}
                >
                  {w("setup.states_all")}
                </ToggleChip>
                {data.ufs.map((uf) => (
                  <ToggleChip
                    key={uf}
                    name="states"
                    value={uf}
                    checked={shownStates.includes(uf)}
                    disabled={allStates}
                    onChange={(event) => toggleState(uf, event.target.checked)}
                  >
                    {uf}
                  </ToggleChip>
                ))}
              </div>
              {unregistered.length > 0 ? (
                <p className="text-text-primary m-0 flex items-start gap-2 text-sm" role="status">
                  <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
                  {unregistered.length > 4
                    ? w("setup.states_no_oab_many", { count: unregistered.length })
                    : w("setup.states_no_oab", { states: listed(unregistered, w("setup.and")) })}
                </p>
              ) : null}
            </fieldset>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-text-primary mb-1 text-sm font-semibold">{w("setup.hours")}</legend>
              <div className="grid max-w-sm grid-cols-2 gap-4">
                <Field
                  name="hoursFrom"
                  type="time"
                  label={w("setup.hours_from")}
                  defaultValue={data.operation.hoursFrom}
                />
                <Field name="hoursTo" type="time" label={w("setup.hours_to")} defaultValue={data.operation.hoursTo} />
              </div>
              <label className="text-text-primary flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="saturdays"
                  defaultChecked={data.operation.saturdays}
                  className="accent-primary size-4"
                />
                {w("setup.saturdays")}
              </label>
              <FieldError message={said("operacao", "hours")} />
            </fieldset>
          </fieldset>
          <fieldset className="flex flex-col gap-4">
            <Legend>{w("setup.clients_legend")}</Legend>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-text-primary mb-1 text-sm font-semibold">{w("setup.channels")}</legend>
              <div className="flex flex-wrap gap-2">
                <ToggleChip
                  name="channels_all"
                  checked={allChannels}
                  onChange={(event) => {
                    if (event.target.checked) {
                      setBeforeAll((current) => ({ ...current, channels: shownChannels }));
                      setChannelPick([...CHANNELS]);
                    } else setChannelPick(beforeAll.channels ?? []);
                  }}
                >
                  {w("setup.channels_all")}
                </ToggleChip>
                {CHANNELS.map((channel) => (
                  <ToggleChip
                    key={channel}
                    name="channels"
                    value={channel}
                    checked={shownChannels.includes(channel)}
                    disabled={allChannels}
                    onChange={(event) => setChannelPick(toggleIn(shownChannels, channel, event.target.checked))}
                  >
                    {w(`setup.channel.${channel}`)}
                  </ToggleChip>
                ))}
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-text-primary mb-1 text-sm font-semibold">{w("setup.monthly")}</legend>
              <div className="flex flex-wrap gap-2">
                {MONTHLY.map((band) => (
                  <ChoiceRadio
                    key={band}
                    name="monthly"
                    value={band}
                    checked={data.operation.monthlyCases === band}
                    label={w(`setup.monthly.${band}`)}
                  />
                ))}
              </div>
            </fieldset>
            <SelectField
              name="system"
              label={w("setup.system")}
              options={SYSTEMS.map((system) => ({ value: system, label: w(`setup.system.${system}`) }))}
              placeholder={w("settings.choose")}
              defaultValue={data.operation.previousSystem ?? ""}
              className="max-w-sm"
            />
          </fieldset>
          <fieldset className="flex flex-col gap-4">
            <Legend>{w("setup.works_legend")}</Legend>
            <YesNo name="finance" label={w("setup.finance")} value={data.operation.keepsFinance} w={w} />
          </fieldset>
          {general("operacao")}
        </>
      ),
    },
    equipe: {
      key: "equipe",
      label: w("setup.step.equipe"),
      title: w("setup.team_title"),
      hint: w("setup.team_hint"),
      done: data.done.equipe,
      busyLabel: w("setup.working"),
      onPrimary: async (form) => (await saveTeam(form, false)) && (ends("equipe") ? finish(hasWhatsapp) : true),
      onLeave: (form) => saveTeam(form, true),
      content: (
        <>
          <fieldset className="flex flex-col gap-2">
            <div className="grid gap-3 sm:grid-cols-2">
              <ChoiceCard
                name="team"
                value="alone"
                title={w("setup.team_alone")}
                line={w("setup.team_alone_line")}
                checked={worksAlone === true}
                onChange={() => setWorksAlone(true)}
              />
              <ChoiceCard
                name="team"
                value="with"
                title={w("setup.team_with")}
                line={w("setup.team_with_line")}
                checked={worksAlone === false}
                onChange={() => setWorksAlone(false)}
              />
            </div>
            <FieldError message={said("equipe", "team")} />
          </fieldset>
          {/* Saved as a firm with a team and nobody in it yet: why the step stays open in the list. */}
          {data.team.worksAlone === false &&
          worksAlone === false &&
          data.team.people.length === 0 &&
          data.team.open.length === 0 &&
          invited === null ? (
            <p className="text-text-secondary-dark text-sm">{w("setup.team_waits_invite")}</p>
          ) : null}
          {data.team.people.length > 0 || data.team.open.length > 0 ? (
            <div className="flex flex-col gap-1">
              <p className="text-text-primary text-sm font-semibold">{w("setup.team_now")}</p>
              <ul className="text-text-secondary-dark flex flex-col gap-0.5 text-sm">
                {data.team.people.map((name, position) => (
                  <li key={`p${position}`}>{name || w("team.no_name")}</li>
                ))}
                {data.team.open.map((email) => (
                  <li key={email}>
                    {email} · {w("setup.team_open")}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {worksAlone === false ? (
            <>
              <fieldset className="flex flex-col gap-3">
                <Legend>{w("setup.invite_legend")}</Legend>
                <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
                  <Field
                    name="inviteEmail"
                    type="email"
                    label={w("team.field_email")}
                    hint={w("setup.invite_hint")}
                    autoComplete="off"
                    maxLength={254}
                    value={inviteEmail}
                    onChange={(event) => setInviteEmail(event.target.value)}
                  />
                  <SelectField
                    name="inviteFunction"
                    label={w("team.field_function")}
                    options={data.functions}
                    placeholder={w("settings.choose")}
                    value={inviteFunction}
                    onChange={(event) => setInviteFunction(event.target.value)}
                  />
                </div>
                <FieldError message={said("equipe", "invite")} />
                <Button
                  variant="outline"
                  className="self-start"
                  disabled={inviting || !inviteEmail.trim()}
                  onClick={() => startInviting(async () => void (await sendInvite()))}
                >
                  {inviting ? w("team.inviting") : w("setup.invite")}
                </Button>
                {invited ? (
                  <div className="flex flex-col gap-2">
                    <Notice tone="success">{w("team.invited", { email: invited.email })}</Notice>
                    {invited.link ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="bg-grey-50 text-text-primary min-w-0 flex-1 rounded-md px-3 py-2 font-mono text-xs break-all">
                          {invited.link}
                        </code>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            void navigator.clipboard.writeText(invited.link ?? "").then(() => setCopied(true));
                          }}
                        >
                          {copied ? w("team.copied") : w("team.copy")}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </fieldset>
              <YesNo name="controladoria" label={w("setup.controladoria")} value={data.team.controladoria} w={w} />
            </>
          ) : null}
          {data.me.decides ? (
            <fieldset className="flex flex-col gap-3">
              <Legend>{w("setup.signers_legend")}</Legend>
              <p className="text-text-secondary-dark text-sm">{w("setup.signers_lead")}</p>
              {data.team.lawyers.length === 0 ? (
                <p className="text-text-muted text-sm">{w("setup.signers_none")}</p>
              ) : (
                data.team.lawyers.map((lawyer) => (
                  <Switch
                    key={lawyer.id}
                    name="signer"
                    value={lawyer.id}
                    defaultChecked={lawyer.signs}
                    label={w("setup.signer_switch", { name: lawyer.name || w("team.no_name") })}
                    error={said("equipe", `signer:${lawyer.id}`)}
                  />
                ))
              )}
            </fieldset>
          ) : null}
          {general("equipe")}
        </>
      ),
    },
    protocolo: {
      key: "protocolo",
      label: w("setup.step.protocolo"),
      title: firm ? w("setup.filing_title_firm") : w("setup.filing_title_me"),
      hint: firm ? w("setup.filing_hint_firm") : w("setup.filing_hint_me"),
      done: data.done.protocolo,
      busyLabel: w("setup.working"),
      onPrimary: async (form) => (await saveFiling(false, form)) && (ends("protocolo") ? finish(hasWhatsapp) : true),
      onLeave: (form) => saveFiling(true, form),
      content: (
        <>
          <FilingFields
            data={filing}
            words={words.filing}
            firmDraft={firmDraft}
            onFirmToggle={(way, on) => {
              setFirmTouched(true);
              setFirmDraft((current) =>
                on ? [...new Set([...current, way])] : current.filter((item) => item !== way),
              );
            }}
            drafts={wayDrafts}
            onWay={(key, way) => setWayDrafts((current) => ({ ...current, [key]: way }))}
            common={common}
            onCommon={(way) => {
              setCommonDraft(way);
              setWayDrafts({});
            }}
            aware={filingAware}
            onAware={setFilingAware}
            errorAt={filingRefusal}
          />
          {data.lawyerFiling.askCpf ? (
            <Field
              name="cpf"
              label={w("setup.cpf_label")}
              hint={w("setup.cpf_hint")}
              inputMode="numeric"
              autoComplete="off"
              className="max-w-xs"
              error={filingRefusal("cpf")}
            />
          ) : data.lawyerFiling.cpf ? (
            <p className="text-text-primary m-0 text-sm">{w("setup.cpf_shown", { cpf: data.lawyerFiling.cpf })}</p>
          ) : null}
          {firm && data.lawyerFiling.acts.length > 0 ? (
            <fieldset className="flex flex-col gap-3">
              <Legend>{w("setup.acts_title")}</Legend>
              <p className="text-text-secondary-dark m-0 text-sm">{w("setup.acts_lead")}</p>
              {data.lawyerFiling.acts.map((act) => (
                <Switch key={act.key} name={`act_${act.key}`} defaultChecked={act.auto} label={act.title} />
              ))}
              <FieldError message={filingRefusal("acts")} />
            </fieldset>
          ) : null}
          {refusals.protocolo?.code && !refusals.protocolo.field ? (
            <Notice tone="error">{filingMessage(refusals.protocolo.code)}</Notice>
          ) : null}
        </>
      ),
    },
    perfil: {
      key: "perfil",
      label: w("setup.step.perfil"),
      title: w("setup.profile_title"),
      hint: w("setup.profile_hint"),
      done: data.done.perfil,
      // What the person changed is saved as theirs ("Usar o perfil"), a draft as OneJur wrote it is approved.
      primaryLabel: profileDirty
        ? w(ends("perfil") ? "setup.profile_save_end" : "setup.profile_save")
        : toApprove
          ? w(ends("perfil") ? "setup.profile_approve_end" : "setup.profile_approve")
          : undefined,
      busyLabel: profileDirty
        ? w("setup.profile_saving")
        : toApprove
          ? w("setup.profile_approving")
          : w("setup.working"),
      canAdvance: !retrying && !reading,
      onPrimary: async () => (await saveProfile(false)) && (ends("perfil") ? finish(hasWhatsapp) : true),
      onLeave: () => saveProfile(true),
      content: (
        <>
          {data.profile.state === "waits_operation" ? <Notice tone="info">{w("setup.profile_waits")}</Notice> : null}
          {data.profile.state === "writing" ? (
            <StateLine
              doing={data.profile.shown ? w("setup.profile_rewriting") : w("setup.profile_writing")}
              progress={w("setup.profile_writing_line")}
            />
          ) : null}
          {data.profile.failed && data.profile.state !== "writing" ? (
            data.profile.shown ? (
              <Notice tone="error">{w("setup.profile_change_failed")}</Notice>
            ) : (
              <div className="flex flex-col gap-3">
                <Notice tone="error">{w("setup.profile_failed")}</Notice>
                <Button
                  variant="outline"
                  className="self-start"
                  disabled={retrying}
                  onClick={() => startRetrying(async () => void (await askProfile(false)))}
                >
                  {retrying ? w("setup.profile_asking") : w("setup.profile_retry")}
                </Button>
              </div>
            )
          ) : null}
          {shownProfile && profileDraft ? (
            <>
              {shownProfile.draft ? (
                <Notice tone="warning">{w("setup.profile_check")}</Notice>
              ) : shownProfile.approvedDay ? (
                <Notice tone="success">{w("setup.profile_approved", { day: shownProfile.approvedDay })}</Notice>
              ) : null}
              {editable ? (
                <ProfileEditor
                  base={shownProfile.profile}
                  draft={profileDraft}
                  examples={shownProfile.examples}
                  problems={profileFound}
                  onChange={(draft) => setProfileEdit({ version: shownProfile.id, draft })}
                  w={w}
                />
              ) : null}
            </>
          ) : null}
          {said("perfil", "marked") && Object.keys(profileFound).length > 0 ? (
            <Notice tone="error">{said("perfil", "marked")}</Notice>
          ) : null}
          {editable && !profileDirty && !data.profile.siteRead ? (
            siteOpen ? (
              <fieldset className="flex flex-col gap-3">
                <Field
                  name="site"
                  label={w("setup.profile_site_field")}
                  hint={w("setup.profile_site_hint")}
                  inputMode="url"
                  autoComplete="url"
                  maxLength={300}
                  value={site}
                  onChange={(event) => setSite(event.target.value)}
                  error={said("perfil", "site")}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={reading || site.trim() === ""}
                    onClick={() => startReading(async () => void (await askProfile(true)))}
                  >
                    {reading ? w("setup.profile_asking") : w("setup.profile_site_send")}
                  </Button>
                  <Button
                    variant="text"
                    onClick={() => {
                      setSiteOpen(false);
                      setSite("");
                    }}
                  >
                    {w("setup.profile_site_drop")}
                  </Button>
                </div>
              </fieldset>
            ) : (
              <Button variant="text" className="self-start" onClick={() => setSiteOpen(true)}>
                {w("setup.profile_site_open")}
              </Button>
            )
          ) : null}
          {general("perfil")}
        </>
      ),
    },
    roteiros: {
      key: "roteiros",
      label: w("setup.step.roteiros"),
      title: w("setup.scripts_title"),
      hint: w("setup.scripts_hint"),
      done: data.done.roteiros,
      primaryLabel: scripts.primaryLabel(ends("roteiros")),
      busyLabel: scripts.busyLabel,
      canAdvance: scripts.canAdvance,
      onPrimary: async () => (await scripts.save(false)) && (ends("roteiros") ? finish(hasWhatsapp) : true),
      onLeave: () => scripts.save(true),
      content: (
        <>
          {scripts.content}
          {general("roteiros")}
        </>
      ),
    },
    assinatura: {
      key: "assinatura",
      label: w("setup.step.assinatura"),
      title: w("setup.signature_title"),
      hint: w("setup.signature_hint"),
      done: data.done.assinatura,
      busyLabel: words.signature.saving,
      canAdvance: !connecting,
      // A token typed and not yet connected is connected by "Continuar" too; a refusal keeps the person here.
      onPrimary: async (form) => {
        if (text(new FormData(form), "token") && !(await connectSignature(form))) return false;
        if (!(await saveFees(form))) return false;
        return ends("assinatura") ? finish(hasWhatsapp) : true;
      },
      content: (
        <>
          {data.signature ? (
            <SignatureInStep
              key={data.signature.inUse ?? "none"}
              words={words.signature}
              inUse={data.signature.inUse}
              simulator={data.signature.simulator}
              state={signature}
              pending={connecting}
              onConnect={(form) => startConnecting(async () => void (await connectSignature(form)))}
            />
          ) : (
            <Notice tone="error">{w("setup.signature_failed")}</Notice>
          )}
          {firm ? papers : null}
          {firm && data.fees ? <FeesInStep data={data.fees} words={words.fees} error={feesError} /> : null}
        </>
      ),
    },
    canais: {
      key: "canais",
      label: w("setup.step.canais"),
      title: w("setup.channel_title"),
      hint: w("setup.channel_hint"),
      done: data.done.canais,
      onPrimary: async () => (ends("canais") ? finish(hasWhatsapp) : true),
      content: channel,
    },
  };

  const hasLater = hasWhatsapp;
  return (
    <SetupWizard
      steps={keys.map((key) => stepOf[key])}
      index={index}
      onIndexChange={(next) => {
        setIndex(next);
        window.scrollTo({ top: 0 });
      }}
      later={
        hasLater
          ? {
              label: w("setup.later"),
              run: async () => {
                const state = await answerSetupAction(data.kind);
                if (state.code) {
                  setRefusals((current) => ({ ...current, [keys[index] as SetupStepKey]: state }));
                  return;
                }
                router.push("/inicio");
              },
            }
          : undefined
      }
      words={{
        stepOf: w("setup.step_of"),
        stepNext: w("setup.step_next"),
        steps: w("setup.steps"),
        stepDone: w("setup.step_done"),
        back: w("setup.back"),
        continue: w("setup.continue"),
        finish: w("setup.finish"),
        working: w("setup.working"),
      }}
    />
  );
}

/** How many lawsuits of the DJEN told an area, for its chip (TB-035). */
function proposalCount(xray: SetupData["areas"]["xray"], key: string): number {
  return xray?.proposal.find((item) => item.area === key)?.lawsuits ?? 0;
}

/**
 * What OneJur read of the DJEN to propose the areas (TB-035), said above the chips: reading, read (the proposal marked
 * below, which may err), nothing found, or failed; where nothing was read yet, the person asks it.
 */
function XrayLine({ xray, canAsk, w }: { xray: SetupData["areas"]["xray"]; canAsk: boolean; w: Say }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!xray) return null;
  if (xray.state === "none") {
    if (!canAsk) return null;
    return (
      <span className="flex flex-col gap-1">
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const result = await askFirmXrayAction().catch(() => ({ code: "failed" }));
            setBusy(false);
            setFailed(Boolean(result.code));
            router.refresh();
          }}
        >
          {busy ? w("setup.working") : w("setup.xray_ask")}
        </Button>
        {failed ? <span className="text-text-primary text-sm">{w("setup.xray_failed")}</span> : null}
      </span>
    );
  }
  const line =
    xray.state === "reading"
      ? w("setup.xray_reading")
      : xray.state === "failed"
        ? w("setup.xray_failed")
        : xray.proposal.length === 0
          ? w("setup.xray_none")
          : w("setup.xray_read");
  return (
    <span className="flex flex-col gap-0.5" role="status">
      <span className="text-text-primary text-sm">{line}</span>
      {xray.state === "read" && xray.proposal.length > 0 ? (
        <span className="text-text-muted text-xs">{w("setup.xray_may_err")}</span>
      ) : null}
    </span>
  );
}
