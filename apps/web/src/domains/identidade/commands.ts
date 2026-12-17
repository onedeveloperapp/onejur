// The commands of the identity domain (docs/PLANO.md 4.3): founding a firm and joining one, for a person in no firm
// (they allow no_firm, and the database answers already_in_firm to anyone else); inviting and revoking, for who
// manages the firm. A page's "use server" file calls these.
import { UFS } from "@onejur/fields";
import { SCRIPT_CHANGE_MOST, scriptOf, WITHDRAW_REASON_MOST } from "@onejur/rules/area-script";
import { CHANGE_MOST, profileOf, SITE_MOST } from "@onejur/rules/personality";
import { z } from "zod";
import { action } from "../../infra/action.ts";
import { currentClaims } from "../../infra/session.ts";
import { checkSignatureAccount } from "../../infra/signatures.ts";
import { standIn } from "../../infra/stand-in.ts";
import { serverVault } from "../../infra/vault.ts";
import { readFirmConnections } from "./queries.ts";

const FUNCTIONS = ["socio", "advogado", "controladoria", "atendimento"] as const;

/** Founds the firm of an invitation of the operator; the person becomes its titular. */
export const foundFirm = action(
  z.object({
    invitation: z.uuid(),
    name: z.string().trim().min(2).max(120),
    function: z.enum(FUNCTIONS),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.found_firm(${input.invitation}, ${input.name}, ${input.function}::core.firm_function) as id`;
    return { firm: row?.id ?? null };
  },
  // The database refuses a person already in a firm (already_in_firm), with its own words.
  { allow: ["no_firm", "ok"] },
);

/** Joins the firm of an invitation, with its role and function. */
export const acceptInvitation = action(
  z.object({ invitation: z.uuid() }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`select api.accept_invitation(${input.invitation}) as id`;
    return { firm: row?.id ?? null };
  },
  // The database refuses a person already in a firm (already_in_firm), with its own words.
  { allow: ["no_firm", "ok"] },
);

/** Invites an address to the firm; the link comes back at once, to copy. */
export const invite = action(
  z.object({
    email: z.email().max(254),
    role: z.enum(["admin", "member"]),
    function: z.enum(FUNCTIONS),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ invitation_id: string; token: string }[]>`
      select * from api.invite(${input.email}, ${input.role}::core.firm_role, ${input.function}::core.firm_function)`;
    return { invitation: row?.invitation_id ?? null, token: row?.token ?? null };
  },
);

/** Revokes an open invitation of the firm. */
export const revokeInvitation = action(z.object({ invitation: z.uuid() }), async (input, { tx }) => {
  await tx`select api.revoke_invitation(${input.invitation})`;
  return null;
});

/** Changes what a person does in the firm. */
export const setMemberFunction = action(
  z.object({ person: z.uuid(), function: z.enum(FUNCTIONS) }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select api.set_member_function(${input.person}, ${input.function}::core.firm_function) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/** Makes a member an admin, or an admin a member: the titular only. */
export const setMemberRole = action(
  z.object({ person: z.uuid(), role: z.enum(["admin", "member"]) }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select api.set_member_role(${input.person}, ${input.role}::core.firm_role) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/** Takes a person out of the firm. */
export const removeMember = action(z.object({ person: z.uuid() }), async (input, { tx }) => {
  await tx`select api.remove_member(${input.person})`;
  return null;
});

/** The person leaves the firm. */
export const leaveFirm = action(z.object({}), async (_input, { tx }) => {
  await tx`select api.leave_firm()`;
  return null;
});

/** Hands the firm to another of its people; the titular stays as an admin. */
export const transferOwnership = action(z.object({ person: z.uuid() }), async (input, { tx }) => {
  await tx`select api.transfer_ownership(${input.person})`;
  return null;
});

/** The person's own name and time zone (parity ID-039). */
export const setMyProfile = action(
  z.object({ name: z.string().max(200), timeZone: z.string().max(64) }),
  async (input, { tx }) => {
    const [row] = await tx<
      { outcome: string }[]
    >`select api.set_my_profile(${input.name}, ${input.timeZone}) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
  // An operator has no firm, and a name of their own all the same (the console's "Sua conta").
  { allow: ["ok", "no_firm"] },
);

/** The person's photo in the firm (parity ID-039): a file they sent, of the purpose photo. */
export const setMyPhoto = action(z.object({ file: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.set_my_photo(${input.file}) as outcome`;
  return { changed: row?.outcome === "set" };
});

/** The person's initials again in place of their photo. */
export const removeMyPhoto = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.remove_my_photo() as outcome`;
  return { changed: row?.outcome === "removed" };
});

/** The person's own WhatsApp (parity ID-039; the owner, 2026-11-14). */
export const setMyWhatsapp = action(z.object({ phone: z.string().max(40) }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.set_my_whatsapp(${input.phone}) as outcome`;
  return { changed: row?.outcome === "changed" };
});

/** Whether the platform's news reach the person by e-mail (parity ID-039). */
export const setMyNews = action(z.object({ on: z.boolean() }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.set_my_news(${input.on}) as outcome`;
  return { changed: row?.outcome === "changed" };
});

/** Whether the urgent lines of the person's bell reach their own WhatsApp too, from the platform's number (2026-12-15). */
export const setMyTeamWhatsapp = action(z.object({ on: z.boolean() }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.set_my_team_whatsapp(${input.on}) as outcome`;
  return { changed: row?.outcome === "changed" };
});

/** Adds a registration at the bar of the person (parity ID-020). */
export const addBarRegistration = action(
  z.object({
    uf: z.enum(UFS),
    number: z.string().trim().min(1).max(20),
    kind: z.enum(["principal", "suplementar"]),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ id: string }[]>`
      select api.add_bar_registration(${input.uf}, ${input.number}, ${input.kind}) as id`;
    return { registration: row?.id ?? null };
  },
);

/** Removes one of the person's registrations at the bar. */
export const removeBarRegistration = action(z.object({ registration: z.uuid() }), async (input, { tx }) => {
  await tx`select api.remove_bar_registration(${input.registration})`;
  return null;
});

/** Renames the firm: who manages the firm account (parity ID-021). */
export const renameFirm = action(z.object({ name: z.string().max(200) }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.rename_firm(${input.name}) as outcome`;
  return { changed: row?.outcome === "changed" };
});

const officeText = z.string().max(200);

/** Where the firm is, for the power of attorney: who manages the firm account (parity ID-022). */
export const setFirmOffice = action(
  z.object({
    postalCode: officeText,
    street: officeText,
    number: officeText,
    complement: officeText,
    district: officeText,
    city: officeText,
    uf: officeText,
    email: officeText,
    societyUf: officeText,
    societyNumber: officeText,
    cnpj: officeText,
    phone: officeText,
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select api.set_firm_office(
        p_postal_code => ${input.postalCode}, p_street => ${input.street}, p_number => ${input.number},
        p_complement => ${input.complement}, p_district => ${input.district}, p_city => ${input.city},
        p_uf => ${input.uf}, p_email => ${input.email}, p_society_uf => ${input.societyUf},
        p_society_number => ${input.societyNumber}, p_cnpj => ${input.cnpj}, p_phone => ${input.phone}
      ) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/** What OneJur read of the firm in its papers is right (parity ID-023). Who manages the firm account. */
export const confirmFirmOffice = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.confirm_firm_office() as outcome`;
  return { changed: row?.outcome === "confirmed" };
});

/**
 * Who decides for a test firm erases its work to test again (parity ID-046; D44), the word "apagar" typed; the
 * database checks the mark, the person and the word again. Answers how many rows went, by topic.
 */
export const clearTestData = action(z.object({ word: z.string().max(40) }), async (input, { tx }) => {
  const [row] = await tx<{ counts: Record<string, number> }[]>`select api.clear_test_data(${input.word}) as counts`;
  return { counts: row?.counts ?? {} };
});

const brandColor = z.string().regex(/^#[0-9a-fA-F]{6}$/u);

/**
 * The firm's logo (parity ID-032): a file of the purpose brand the browser sent, already a PNG that fits 800 by 400,
 * with the main colour it read of it by the rule (null when the logo has none). Who manages the firm account.
 */
export const setFirmLogo = action(z.object({ file: z.uuid(), color: brandColor.nullable() }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`
      select api.set_firm_logo(${input.file}::uuid, ${input.color}) as outcome`;
  return { changed: row?.outcome === "set" };
});

/** The firm's main colour chosen by a person, or given back to the logo's (null). Who manages the firm account. */
export const setFirmColor = action(z.object({ color: brandColor.nullable() }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.set_firm_color(${input.color}) as outcome`;
  return { changed: row?.outcome === "set" };
});

/**
 * The firm's letterhead (parity ID-033): a file of the purpose letterhead the person sent, a Word document or a PDF,
 * which OneJur's worker copies as the firm's paper; a new one waits its own confirmation. Who manages the firm account.
 */
export const setFirmLetterhead = action(z.object({ file: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.set_firm_letterhead(${input.file}::uuid) as outcome`;
  return { changed: row?.outcome === "set" };
});

/** The person saw the page of example: OneJur writes on the letterhead from now on (refused before it is ready). */
export const confirmFirmLetterhead = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.confirm_firm_letterhead() as outcome`;
  return { changed: row?.outcome === "confirmed" };
});

/** The firm writes on plain paper again; the files it sent and the paper OneJur copied are taken back. */
export const removeFirmLetterhead = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.remove_firm_letterhead() as outcome`;
  return { changed: row?.outcome === "removed" };
});

/**
 * Lets OneJur's support into the firm for some hours, with a note (parity OP-018): who manages the firm account or
 * decides for it; a new one replaces the open one. The database holds the hours to what the platform allows.
 */
export const grantSupportAccess = action(
  z.object({ hours: z.coerce.number().int().min(1).max(10_000), note: z.string().max(400) }),
  async (input, { tx }) => {
    const [row] = await tx<{ until: Date }[]>`select api.grant_support_access(${input.hours}, ${input.note}) as until`;
    return { until: row?.until ?? null };
  },
);

/** Answers the support's request "not now" (parity OP-019): the request closes and leaves what waits for the firm. */
export const declineSupportRequest = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.decline_support_request() as outcome`;
  return { declined: row?.outcome === "declined" };
});

/** Ends the support's access at once (parity OP-018); a visit going on keeps its minutes and writes nothing. */
export const endSupportAccess = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.end_support_access() as outcome`;
  return { ended: row?.outcome === "ended" };
});

/**
 * Starts connecting an account of the firm at a vendor (parity ID-045): who manages the firm, at aal2. Returns the
 * connection the server then seals the vendor's token under; starting the same account again reuses it.
 */
export const beginConnection = action(
  z.object({
    provider: z.string().trim().min(2).max(40),
    externalId: z.string().trim().max(200).nullish(),
    label: z.string().max(200).nullish(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ started: { connection_id: string; org_id: string; outcome: "started" | "existing" } }[]>`
      select api.begin_connection(${input.provider}, ${input.externalId ?? null}, ${input.label ?? null}) as started`;
    return { connectionId: row!.started.connection_id, orgId: row!.started.org_id, outcome: row!.started.outcome };
  },
);

/** The firm's signature account connected: the papers OneJur sends alone go now (parity CA-050). */
const signatureAccountReady = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ n: number }[]>`select api.signature_account_ready() as n`;
  return { asked: row?.n ?? 0 };
});

/**
 * Connects the signature platform's stand-in as the firm's signature account (SIGNATURES_SIMULATOR, parity CA-050):
 * only where the stand-in stands, never in production; who manages the firm account, at aal2, as any connection. Its
 * seal holds no secret of anybody's, only what the stand-in is, so the same door as ZapSign's is walked.
 */
export async function connectSignatureSimulator(): Promise<{ ok: true } | { ok: false; code: string }> {
  if (!standIn("SIGNATURES_SIMULATOR")) return { ok: false, code: "simulator_off" };
  const started = await beginConnection({ provider: "signature.simulador", label: "Simulador de assinatura" });
  if (!started.ok) return { ok: false, code: started.code };
  const vault = serverVault();
  if (!vault) return { ok: false, code: "vault_unavailable" };
  const sealed = await vault.seal(
    { orgId: started.data.orgId, connectionId: started.data.connectionId },
    { provider: "simulador", environment: "sandbox" },
  );
  if (sealed.kind === "refused") return { ok: false, code: sealed.code };
  const ready = await signatureAccountReady({});
  return ready.ok ? { ok: true } : { ok: false, code: ready.code };
}

/** What connecting a signature account came to: connected, a safe of D4Sign to choose, or a refusal's code. */
export type SignatureConnected =
  | { ok: true }
  | { ok: false; code: "signature_choose_safe"; safes: { uuid: string; name: string }[] }
  | { ok: false; code: string };

const signatureGiven = z.object({
  method: z.enum(["zapsign", "d4sign"]),
  sandbox: z.boolean(),
  token: z.string().trim().min(8).max(400),
  cryptKey: z.string().trim().max(400).nullish(),
  safe: z.uuid().nullish(),
});

/**
 * Connects the firm's own account at ZapSign or D4Sign as its signature account (parity CA-050), for who manages the
 * firm account: the permission read first, so nobody else makes OneJur call a platform with a token; the account
 * checked at its platform (infra/signatures.ts); then the connection started and its token sealed in the vault, with
 * the hash of the webhook's secret beside it; and the papers that waited for an account asked to go. A D4Sign account
 * with several safes answers them, for the person to choose one.
 */
export async function connectSignatureAccount(input: unknown): Promise<SignatureConnected> {
  const parsed = signatureGiven.safeParse(input);
  if (!parsed.success) return { ok: false, code: "signature_fields" };
  const given = parsed.data;
  const claims = await currentClaims();
  if (!claims) return { ok: false, code: "no_session" };
  const read = await readFirmConnections(claims).catch(() => null);
  if (!read?.viewer.ok || !read.connections) return { ok: false, code: "failed" };
  if (!read.connections.manages) return { ok: false, code: "not_allowed" };
  const provider = `signature.${given.method}`;
  const before = read.connections.connections.find((c) => c.provider === provider && c.custody === null);
  const previous = before?.metadata.webhook_id;
  const vault = serverVault();
  if (!vault) return { ok: false, code: "vault_unavailable" };
  const checked = await checkSignatureAccount({
    method: given.method,
    environment: given.sandbox ? "sandbox" : "production",
    token: given.token,
    cryptKey: given.cryptKey || null,
    safe: given.safe ?? null,
    previousWebhook: typeof previous === "string" ? previous : null,
  });
  if (checked.kind === "refused") return { ok: false, code: checked.code };
  if (checked.kind === "choose_safe") return { ok: false, code: "signature_choose_safe", safes: checked.safes };
  const started = await beginConnection({ provider, label: checked.label });
  if (!started.ok) return { ok: false, code: started.code };
  const sealed = await vault.seal(
    { orgId: started.data.orgId, connectionId: started.data.connectionId },
    checked.payload,
    { metadata: checked.metadata },
  );
  if (sealed.kind === "refused") return { ok: false, code: sealed.code };
  const ready = await signatureAccountReady({});
  return ready.ok ? { ok: true } : { ok: false, code: ready.code };
}

/** Ends an account of the firm at a vendor: its token is discarded at once (parity ID-045). */
export const disconnectConnection = action(z.object({ connection: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: "disconnected" | "unchanged" }[]>`
    select api.disconnect_connection(${input.connection}) as outcome`;
  return { outcome: row?.outcome ?? "unchanged" };
});

/**
 * A lawyer starts a custody of their own (parity ID-059, ID-060), at aal2: the authorization of their cloud signature
 * at a PSC, or their login at a court's system. Returns the connection the server then seals under, for that lawyer
 * alone (infra/custody.ts); starting again for the same PSC or court reuses it.
 */
export const beginCustody = action(
  z.object({
    custody: z.enum(["cloud_signature", "court_login"]),
    provider: z.string().trim().min(5).max(40),
    label: z.string().max(200).nullish(),
  }),
  async (input, { tx }) => {
    const [row] = await tx<{ started: { connection_id: string; org_id: string; outcome: "started" | "existing" } }[]>`
      select api.begin_custody(${input.custody}, ${input.provider}, ${input.label ?? null}) as started`;
    return { connectionId: row!.started.connection_id, orgId: row!.started.org_id, outcome: row!.started.outcome };
  },
);

/** Ends a lawyer's custody at once: by the lawyer, a sócio or who manages the firm (parity ID-059, ID-060). */
export const endCustody = action(z.object({ connection: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: "ended" | "unchanged" }[]>`select api.end_custody(${input.connection}) as outcome`;
  return { outcome: row?.outcome ?? "unchanged" };
});

const UF_LIST = UFS as readonly string[];
const hour = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/u);

/**
 * How the firm works and the areas it attends (parity ID-027, the step "Como trabalha"): who manages the firm account.
 * The database checks each answer again and holds the plan's count of areas. Returns how many areas the firm has.
 */
export const saveOperation = action(
  z.object({
    states: z.array(z.string().refine((uf) => UF_LIST.includes(uf))).max(27),
    channels: z.array(z.enum(["indicacao", "anuncio", "agencia", "carteira", "outro"])).max(5),
    monthlyCases: z.enum(["ate_20", "ate_100", "ate_500", "mais_500"]).nullable(),
    hoursFrom: hour.nullable(),
    hoursTo: hour.nullable(),
    saturdays: z.boolean(),
    previousSystem: z.enum(["nenhum", "astrea", "advbox", "projuris", "planilha", "outro"]).nullable(),
    keepsFinance: z.boolean().nullable(),
    areas: z
      .array(
        z.object({
          lawArea: z.string().max(40).nullable(),
          name: z.string().max(80).nullable(),
          /** Proposed by OneJur from the DJEN and kept by the person (TB-035). */
          xray: z.boolean().optional(),
        }),
      )
      .max(40),
  }),
  async (input, { tx }) => {
    const operation = {
      states: input.states,
      channels: input.channels,
      monthly_cases: input.monthlyCases,
      hours_from: input.hoursFrom,
      hours_to: input.hoursTo,
      saturdays: input.saturdays,
      previous_system: input.previousSystem,
      keeps_finance: input.keepsFinance,
    };
    const areas = input.areas.map((area) =>
      area.lawArea ? { law_area: area.lawArea, ...(area.xray ? { source: "xray" } : {}) } : { name: area.name },
    );
    const [row] = await tx<{ areas: number }[]>`
      select api.save_operation(${tx.json(operation)}::jsonb, ${tx.json(areas)}::jsonb) as areas`;
    return { areas: row?.areas ?? 0 };
  },
);

/** Whether the firm works alone and whether it has a controladoria (parity ID-027, the step "Equipe"). */
export const saveTeam = action(
  z.object({ worksAlone: z.boolean(), controladoria: z.boolean().nullable() }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`
      select api.save_team(${input.worksAlone}, ${input.controladoria}) as outcome`;
    return { changed: row?.outcome === "changed" };
  },
);

/** Who signs what OneJur prepares for the firm: a partner or who manages the firm account chooses. */
export const setSigner = action(z.object({ person: z.uuid(), signs: z.boolean() }), async (input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.set_signer(${input.person}, ${input.signs}) as outcome`;
  return { changed: row?.outcome === "changed" };
});

/**
 * Who manages the firm account asks OneJur to write the firm's profile again (ID-035): after a failure, or with their
 * words on what to change and, once, the address of the firm's site. OneJur writes on its own lane and the step
 * follows the database.
 */
export const askPersonality = action(
  z.object({
    change: z.string().max(CHANGE_MOST).nullable(),
    site: z.string().max(SITE_MOST).nullable(),
  }),
  async (input, { tx }) => {
    await tx`select api.ask_personality(${input.change}, ${input.site})`;
    return { asked: true };
  },
);

/** The draft of the profile the person read becomes the firm's profile: who manages the firm account. */
export const approvePersonality = action(z.object({ version: z.uuid() }), async (input, { tx }) => {
  await tx`select api.approve_personality(${input.version}::uuid)`;
  return { approved: true };
});

/**
 * Who manages the firm account writes over the profile OneJur wrote, or the one in force, and it becomes the firm's
 * profile at once (ID-035): the step sends it whole, as `@onejur/rules/personality` keeps it, and the database checks
 * the rules for everybody again.
 */
export const savePersonality = action(z.object({ version: z.uuid(), profile: z.unknown() }), async (input, { tx }) => {
  const profile = profileOf(input.profile) ?? {};
  await tx`select api.save_personality(${input.version}::uuid, ${tx.json(profile as never)}::jsonb)`;
  return { saved: true };
});

/**
 * Who manages the firm account asks OneJur to write the script of an own area again (ID-036): after a failure, or with
 * their words on what to change. OneJur writes on its own lane and the step follows the database.
 */
export const askAreaScript = action(
  z.object({ area: z.uuid(), change: z.string().max(SCRIPT_CHANGE_MOST).nullable() }),
  async (input, { tx }) => {
    await tx`select api.ask_area_script(${input.area}::uuid, ${input.change})`;
    return { asked: true };
  },
);

/**
 * Who manages the firm account sends up to three papers of an area for its script (ID-036): files of purpose
 * area_script the firm sent; OneJur writes the script again reading them.
 */
export const addAreaScriptPapers = action(
  z.object({ area: z.uuid(), files: z.array(z.uuid()).min(1).max(3) }),
  async (input, { tx }) => {
    await tx`select api.add_area_script_papers(${input.area}::uuid, ${input.files}::uuid[])`;
    return { asked: true };
  },
);

/**
 * The person's correction of an area's draft (parity ID-036, ID-A09), kept whole within the shape and the rules of
 * writing; the database checks it again and refuses a promise or a script that is none.
 */
export const saveAreaScript = action(z.object({ version: z.uuid(), script: z.unknown() }), async (input, { tx }) => {
  const script = scriptOf(input.script) ?? {};
  await tx`select api.save_area_script(${input.version}::uuid, ${tx.json(script as never)}::jsonb)`;
  return { saved: true };
});

/** The draft of an area's script the person read is published: the area's script in force. */
export const publishAreaScript = action(z.object({ version: z.uuid() }), async (input, { tx }) => {
  await tx`select api.publish_area_script(${input.version}::uuid)`;
  return { published: true };
});

/** The script in force of an area is withdrawn, with the person's reason; the one published before it, if any, holds. */
export const withdrawAreaScript = action(
  z.object({ version: z.uuid(), reason: z.string().max(WITHDRAW_REASON_MOST) }),
  async (input, { tx }) => {
    await tx`select api.withdraw_area_script(${input.version}::uuid, ${input.reason})`;
    return { withdrawn: true };
  },
);

/** The script in force of an area is copied into a draft to correct (the draft there already, if any). */
export const copyAreaScript = action(z.object({ version: z.uuid() }), async (input, { tx }) => {
  const [row] = await tx<{ draft: string }[]>`select api.copy_area_script(${input.version}::uuid) as draft`;
  return { draft: row?.draft ?? null };
});

/** The firm's setup answered, finished or set aside: who manages the firm account. */
export const answerSetup = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.answer_setup() as outcome`;
  return { changed: row?.outcome === "changed" };
});

/** The person's own setup answered, finished or set aside. */
export const answerMySetup = action(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ outcome: string }[]>`select api.answer_my_setup() as outcome`;
  return { changed: row?.outcome === "changed" };
});

/**
 * The person accepts the legal texts they read (parity ID-A01; D9), each in its version. owed says a text in force is
 * still not accepted: one that changed while they read.
 */
export const acceptTerms = action(
  z.object({ terms: z.array(z.uuid()).max(10) }),
  async (input, { tx }) => {
    const [row] = await tx<{ owed: boolean }[]>`select api.accept_terms(${input.terms}::uuid[]) as owed`;
    return { owed: row?.owed ?? true };
  },
  { allow: ["no_firm", "ok"] },
);

/** Everything OneJur keeps of the person, for them to take away (parity ID-A13), with a firm or without. */
export const exportMyData = action(
  z.object({}),
  async (_input, { tx }) => {
    const [row] = await tx<{ data: Record<string, unknown> }[]>`select api.my_data() as data`;
    return { data: row?.data ?? {} };
  },
  { allow: ["no_firm", "ok"] },
);

/** The person asks for their account to be deleted; the operator carries it out or says why not. */
export const askMyDeletion = action(
  z.object({ note: z.string().max(600) }),
  async (input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`select api.ask_my_deletion(${input.note}) as outcome`;
    return { asked: row?.outcome === "asked" };
  },
  { allow: ["no_firm", "ok"] },
);

/** The person gives up the deletion they asked for. */
export const withdrawMyDeletion = action(
  z.object({}),
  async (_input, { tx }) => {
    const [row] = await tx<{ outcome: string }[]>`select api.withdraw_my_deletion() as outcome`;
    return { withdrawn: row?.outcome === "withdrawn" };
  },
  { allow: ["no_firm", "ok"] },
);
