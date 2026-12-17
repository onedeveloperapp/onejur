"use server";

// The acts of the setups (parity ID-027 to ID-029): each step's "Continuar" sends what the step holds through the
// identity domain's commands, which the database checks again, and says which field a refusal belongs to. A step that
// saved some of its answers before a refusal keeps them: the next "Continuar" finds them unchanged.
import type { AreaScript } from "@onejur/rules/area-script";
import { revalidatePath } from "next/cache";
import {
  addBarRegistration,
  answerMySetup,
  answerSetup,
  approvePersonality,
  addAreaScriptPapers,
  askAreaScript,
  askPersonality,
  copyAreaScript,
  invite,
  publishAreaScript,
  saveAreaScript,
  saveOperation,
  savePersonality,
  saveTeam,
  setMyWhatsapp,
  setSigner,
  withdrawAreaScript,
} from "../../../../domains/identidade/index.ts";
import { finishUpload, startUpload } from "../../../../domains/documentos/index.ts";
import { setAutonomy } from "../../../../domains/ia/index.ts";
import {
  askFirmXray,
  declareLawyerCpf,
  setFirmFilingWays,
  setMyFilingWay,
} from "../../../../domains/tribunais/index.ts";
import { requestOrigin } from "../../../../infra/session.ts";
import { saveOfficeAction } from "../settings/escritorio/actions.ts";

export interface StepState {
  code: string | null;
  /** The field the refusal belongs to, said beside it; null for the step as a whole. */
  field: string | null;
}

const OK: StepState = { code: null, field: null };

function refused(code: string, field: string | null = null): StepState {
  return { code, field };
}

function settled() {
  revalidatePath("/", "layout");
  return OK;
}

const WHATSAPP_CODES = new Set(["whatsapp_required", "whatsapp_invalid", "whatsapp_of_colleague"]);
const REGISTRATION_CODES: Record<string, string> = {
  state_already_registered: "oabUf",
  registration_invalid: "oabNumber",
  registration_in_use: "oabNumber",
  principal_already_registered: "oabNumber",
};

/** Step "Você": the person's WhatsApp, their first registration at the bar, and whether they sign. */
export async function saveYouAction(input: {
  whatsapp: string;
  oabUf: string;
  oabNumber: string;
  /** The person's own id, when they decide who signs; null when the step does not ask it. */
  me: string | null;
  signs: boolean | null;
}): Promise<StepState> {
  const phone = await setMyWhatsapp({ phone: input.whatsapp });
  if (!phone.ok) return refused(phone.code, WHATSAPP_CODES.has(phone.code) ? "whatsapp" : null);
  if (input.oabUf || input.oabNumber) {
    if (!input.oabUf) return refused("uf_invalid", "oabUf");
    const added = await addBarRegistration({ uf: input.oabUf, number: input.oabNumber, kind: "principal" });
    if (!added.ok) {
      const code = added.code === "invalid" ? "registration_invalid" : added.code;
      return refused(code, REGISTRATION_CODES[code] ?? null);
    }
  }
  if (input.me && input.signs !== null) {
    const signer = await setSigner({ person: input.me, signs: input.signs });
    if (!signer.ok) return refused(signer.code, "signs");
  }
  return settled();
}

/** Step "O escritório": the firm's name and office, as "Dados do escritório" saves them. */
export async function saveOfficeStepAction(form: FormData): Promise<StepState> {
  const state = await saveOfficeAction({ code: null, done: false }, form);
  if (state.code) return refused(state.code);
  return settled();
}

/** Step "Como trabalha": the firm's operation and areas. */
export async function saveOperationAction(input: {
  states: string[];
  channels: string[];
  monthlyCases: string | null;
  hoursFrom: string | null;
  hoursTo: string | null;
  saturdays: boolean;
  previousSystem: string | null;
  keepsFinance: boolean | null;
  areas: { lawArea: string | null; name: string | null; xray?: boolean }[];
}): Promise<StepState> {
  const saved = await saveOperation(input);
  if (!saved.ok) {
    const code = saved.code === "invalid" ? "operation_invalid" : saved.code;
    return refused(code, code === "operation_invalid" ? null : "areas");
  }
  return settled();
}

export interface InviteOutcome extends StepState {
  link: string | null;
  email: string | null;
}

/** An invitation made inside the step "Equipe": the link comes back to copy, as on the team's page. */
export async function inviteStepAction(input: { email: string; function: string }): Promise<InviteOutcome> {
  const email = input.email.trim().toLowerCase();
  const made = await invite({ email, role: "member", function: input.function });
  if (!made.ok) return { code: made.code, field: "invite", link: null, email: null };
  revalidatePath("/", "layout");
  const link = made.data.token ? `${await requestOrigin()}/convite/${made.data.token}` : null;
  return { code: null, field: null, link, email };
}

/** Step "Equipe": whether the firm works alone, its controladoria, and who signs among its lawyers. */
export async function saveTeamAction(input: {
  worksAlone: boolean;
  controladoria: boolean | null;
  signers: { person: string; signs: boolean }[];
}): Promise<StepState> {
  const team = await saveTeam({ worksAlone: input.worksAlone, controladoria: input.controladoria });
  if (!team.ok) return refused(team.code === "invalid" ? "team_invalid" : team.code, "team");
  for (const signer of input.signers) {
    const result = await setSigner(signer);
    if (!result.ok) return refused(result.code, `signer:${signer.person}`);
  }
  return settled();
}

/**
 * Step "Como o escritório protocola" / "Como você protocola" (parity TB-110, TB-074, IA-019): the firm's ways first, when
 * who decides said them here, since a lawyer's way is never beyond them; then the person's way in each system they
 * changed or never said, each through the courts' commands, which check the firm's ways and the court's screen again;
 * a lawyer's CPF, typed once, which a cloud certificate is checked against; and each of a lawyer's acts whose mode who
 * decides for the firm changed, through the AI domain's command.
 */
export async function saveFilingStepAction(input: {
  firmWays: ("browser" | "extension" | "hand")[] | null;
  ways: { key: string; court: string; system: "projudi" | "eproc" | "pje" | "esaj" | "outro"; way: string }[];
  cpf?: string | null;
  acts?: { decision: string; mode: "auto" | "approval" }[];
  /** The person said they are aware of the risk of the automated ways they turn on (parity TB-087). */
  aware: boolean;
}): Promise<StepState> {
  if (input.cpf) {
    const cpf = await declareLawyerCpf({ cpf: input.cpf });
    if (!cpf.ok) return refused(cpf.code, "cpf");
  }
  for (const act of input.acts ?? []) {
    const chosen = await setAutonomy({ decision: act.decision, mode: act.mode, samplePercent: null });
    if (!chosen.ok) return refused(chosen.code, "acts");
  }
  if (input.firmWays) {
    const firm = await setFirmFilingWays({ ways: input.firmWays, aware: input.aware });
    if (!firm.ok) return refused(firm.code, firm.code === "filing_risk_unaware" ? "aware" : "firm");
  }
  for (const choice of input.ways) {
    const mine = await setMyFilingWay({
      court: choice.court,
      system: choice.system,
      way: choice.way,
      aware: input.aware,
    });
    if (!mine.ok) return refused(mine.code, mine.code === "filing_risk_unaware" ? "aware" : `way:${choice.key}`);
  }
  return settled();
}

/** Step "Perfil": OneJur is asked to write the profile again, with the change typed and the site, when given. */
export async function askPersonalityAction(input: { change: string | null; site: string | null }): Promise<StepState> {
  const asked = await askPersonality(input);
  if (!asked.ok) {
    const code = asked.code === "invalid" ? "change_invalid" : asked.code;
    return refused(code, code === "site_invalid" ? "site" : code === "change_invalid" ? "change" : null);
  }
  return settled();
}

/**
 * Step "Perfil": the profile as the person wrote it over becomes the firm's profile at once; a text the rules refuse
 * is said beside the step, the fields having named it already.
 */
export async function savePersonalityAction(version: string, profile: unknown): Promise<StepState> {
  const saved = await savePersonality({ version, profile });
  if (!saved.ok) return refused(saved.code);
  return settled();
}

/** Step "Perfil": the draft the person read becomes the firm's profile. */
export async function approvePersonalityAction(version: string): Promise<StepState> {
  const approved = await approvePersonality({ version });
  if (!approved.ok) return refused(approved.code);
  return settled();
}

/**
 * Step "Roteiros": OneJur is asked to write an area's script again, after a failure, with nothing typed, or with the
 * change typed; a refusal of the words is said beside the area's field.
 */
export async function askAreaScriptAction(input: { area: string; change: string | null }): Promise<StepState> {
  const asked = await askAreaScript(input);
  if (!asked.ok) {
    const code = asked.code === "invalid" ? "change_invalid" : asked.code;
    return refused(code, code === "change_invalid" ? `change:${input.area}` : `area:${input.area}`);
  }
  return settled();
}

/**
 * Step "Roteiros": the papers sent for an area's script, reserved and finished as any of the firm's files, are given to
 * OneJur, which writes the script again reading them; a refusal is said in the area's card.
 */
export async function startScriptPaperAction(file: {
  name: string;
  mime: string;
  bytes: number;
}): Promise<{ ok: true; fileId: string; uploadUrl: string } | { ok: false; code: string }> {
  const started = await startUpload({ purpose: "area_script", name: file?.name, mime: file?.mime, bytes: file?.bytes });
  return started.ok
    ? { ok: true, fileId: started.data.fileId, uploadUrl: started.data.uploadUrl }
    : { ok: false, code: started.code };
}

export async function addScriptPapersAction(input: { area: string; files: string[] }): Promise<StepState> {
  for (const fileId of input.files) {
    const finished = await finishUpload({ fileId });
    if (!finished.ok) return refused(finished.code, `area:${input.area}`);
  }
  const added = await addAreaScriptPapers(input);
  if (!added.ok) return refused(added.code === "invalid" ? "papers_invalid" : added.code, `area:${input.area}`);
  return settled();
}

/** The person's correction of an area's draft script, from the editor's panel, which says a refusal itself. */
export async function saveAreaScriptAction(input: { version: string; script: AreaScript }): Promise<StepState> {
  const saved = await saveAreaScript(input);
  if (!saved.ok) return refused(saved.code);
  return settled();
}

/** Step "Roteiros": the drafts the person read and left marked are published, one by one, stopping at a refusal. */
export async function publishAreaScriptsAction(input: { area: string; version: string }[]): Promise<StepState> {
  for (const draft of input) {
    const published = await publishAreaScript({ version: draft.version });
    if (!published.ok) return refused(published.code, `area:${draft.area}`);
  }
  return settled();
}

/** Step "Roteiros": the script in force of an area leaves use, with the person's reason. */
export async function withdrawAreaScriptAction(input: {
  area: string;
  version: string;
  reason: string;
}): Promise<StepState> {
  const withdrawn = await withdrawAreaScript({ version: input.version, reason: input.reason });
  if (!withdrawn.ok) {
    const code = withdrawn.code === "invalid" ? "reason_invalid" : withdrawn.code;
    return refused(code, code === "reason_invalid" ? `reason:${input.area}` : `area:${input.area}`);
  }
  return settled();
}

/** Step "Roteiros": the script in force of an area is copied into a draft to correct. */
export async function copyAreaScriptAction(input: { area: string; version: string }): Promise<StepState> {
  const copied = await copyAreaScript({ version: input.version });
  if (!copied.ok) return refused(copied.code, `area:${input.area}`);
  return settled();
}

/** The end of a setup, finished or set aside: the home opens from then on, and reminds of what is left. */
export async function answerSetupAction(kind: "firm" | "person"): Promise<StepState> {
  const result = kind === "firm" ? await answerSetup({}) : await answerMySetup({});
  if (!result.ok) return refused(result.code);
  return settled();
}

/** OneJur reads the DJEN of the person's registrations to propose the firm's areas (TB-035). */
export async function askFirmXrayAction(): Promise<{ code: string | null }> {
  const asked = await askFirmXray({});
  return { code: asked.ok ? null : asked.code };
}
