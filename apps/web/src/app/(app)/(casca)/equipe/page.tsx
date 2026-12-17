// The team (parity ID-016, ID-017, ID-019, TR-059): who works in the firm, with an account in OneJur or without one,
// for every person of the firm: the role in the account and the function in the work of who has an account, and of
// everybody the bond that says where the pay goes, the role's title, the cost centre, the day of admission and the
// exit; the CPF, the document and the reason of an exit only to who manages the team, never a salary. The numbers
// (people, open invitations, admissions going on) open each view, and a search finds a person. Who manages the team
// admits (from the document, /equipe/admitir), invites (/equipe/convidar), opens a person to change the bond or
// register the exit (/equipe/pessoa/[id]), and changes the account through each row's "⋯"; who looks after the
// hearings also sees who goes to them with no account (TB-111).
import { DotsThreeIcon, EnvelopeSimpleIcon, GavelIcon, SignOutIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import { cookies } from "next/headers";
import Link from "next/link";
import {
  bondWord,
  cpfMiddle,
  dayWord,
  instantDay,
  payWayWord,
  readTime,
  t as w,
  type TimePerson,
} from "../../../../domains/equipe/index.ts";
import {
  identityRefusal,
  identityWords as t,
  readTeam,
  teamActions,
  type TeamInvitation,
  type TeamPerson,
} from "../../../../domains/identidade/index.ts";
import {
  readHearingContacts,
  tribunaisRefusal,
  tribunaisWords,
  type HearingContact,
} from "../../../../domains/tribunais/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { Avatar } from "../../../../ui/avatar.tsx";
import { Button, ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { Field } from "../../../../ui/field.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { NumberCard } from "../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { say } from "../../../../ui/words.ts";
import { ActsMenu, type ActsWords, type MenuAct } from "../../../../ui/acts-menu.tsx";
import {
  removeAction,
  revokeAction,
  searchTeamAction,
  setFunctionAction,
  setRoleAction,
  setSignerAction,
  transferAction,
} from "./actions.ts";
import { ContactsList, type ContactRow, type ContactWords } from "./contacts-card.tsx";
import { EquipeTabs } from "./equipe-tabs.tsx";
import { TEAM_SEARCH_COOKIE, TEAM_SEARCH_MARK, TEAM_SEARCH_MAX, TEAM_VIEWS } from "./search.ts";
import { DAY, functionOptions, refusals, roleWord } from "./team-parts.tsx";

export const metadata = { title: say("frame.menu.equipe") };

const ACT_CODES = [
  "not_allowed",
  "not_a_member",
  "only_owner_changes_managers",
  "owner_cannot_be_removed",
  "owner_is_transferred",
  "owner_transfers_first",
  "use_leave",
  "role_invalid",
  "function_required",
  "already_owner",
  "invitation_not_open",
  "no_firm",
  "invalid",
  "no_session",
  "not_member",
  "not_lawyer",
  "no_registration",
  "signer_invalid",
] as const;

function menuWords(): ActsWords {
  return {
    back: t("team.back"),
    confirm: t("team.confirm"),
    save: t("team.save"),
    working: t("team.working"),
    failed: identityRefusal("failed"),
    errors: refusals(ACT_CODES),
  };
}

// Leaving the firm is the person's own setting, in Perfil (parity ID-039; "each setting has one home").
function personActs(mine: "owner" | "admin" | "member", person: TeamPerson, decides: boolean): MenuAct[] {
  const may = teamActions(mine, person);
  const name = person.display_name ?? t("team.no_name");
  const acts: MenuAct[] = [];
  // Who signs what OneJur prepares (parity ID-030): among those who advocate with a registration at the bar, chosen
  // by a partner or by who manages the firm account.
  if (decides && LAWYER.has(person.firm_function) && person.registered) {
    acts.push(
      person.signs
        ? {
            key: "unsign",
            label: t("team.unmake_signer"),
            title: t("team.unmake_signer_title", { name }),
            line: t("team.unmake_signer_line", { name }),
            run: setSignerAction.bind(null, person.user_id, false),
          }
        : {
            key: "sign",
            label: t("team.make_signer"),
            title: t("team.make_signer_title", { name }),
            line: t("team.make_signer_line", { name }),
            run: setSignerAction.bind(null, person.user_id, true),
          },
    );
  }
  if (may.function) {
    acts.push({
      key: "function",
      label: t("team.change_function"),
      title: t("team.function_title", { name }),
      choose: { label: t("team.field_function"), options: functionOptions(), value: person.firm_function },
      run: setFunctionAction.bind(null, person.user_id),
    });
  }
  if (may.role && person.role === "member") {
    acts.push({
      key: "admin",
      label: t("team.make_admin"),
      title: t("team.make_admin_title", { name }),
      line: t("team.make_admin_line"),
      run: setRoleAction.bind(null, person.user_id, "admin"),
    });
  }
  if (may.role && person.role === "admin") {
    acts.push({
      key: "member",
      label: t("team.make_member"),
      title: t("team.make_member_title", { name }),
      line: t("team.make_member_line"),
      run: setRoleAction.bind(null, person.user_id, "member"),
    });
  }
  if (may.transfer) {
    acts.push({
      key: "transfer",
      label: t("team.transfer"),
      title: t("team.transfer_title", { name }),
      line: t("team.transfer_line", { name }),
      run: transferAction.bind(null, person.user_id),
    });
  }
  if (may.remove) {
    acts.push({
      key: "remove",
      label: t("team.remove"),
      title: t("team.remove_title", { name }),
      line: t("team.remove_line"),
      run: removeAction.bind(null, person.user_id),
    });
  }
  return acts;
}

const LAWYER = new Set(["socio", "advogado"]);

const MENU_ICON = <DotsThreeIcon size={22} weight="bold" aria-hidden />;

/**
 * What the Time says of a person under their name: the bond and where the pay goes, the title, the centre, the days.
 * A bond not said yet is no text for who only reads; who manages the team sees it as owed, in its own mark.
 */
function bondLine(person: TimePerson | null, today: string, manages: boolean): string {
  if (!person) return "";
  const way = payWayWord(person.bond);
  return [
    person.bond ? (way ? `${bondWord(person.bond)}, ${way}` : bondWord(person.bond)) : null,
    person.job_title,
    person.cost_center,
    person.admitted_on
      ? person.admitted_on > today
        ? w("time.starts", { day: dayWord(person.admitted_on) })
        : w("time.since", { day: dayWord(person.admitted_on) })
      : null,
    person.left_on && person.left_on > today ? w("time.leaves", { day: dayWord(person.left_on) }) : null,
    manages && cpfMiddle(person.cpf) ? w("time.cpf", { cpf: cpfMiddle(person.cpf) ?? "" }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The address of a person's panel: their row of the Time, or their account while the Time has no row of them. */
const personHref = (person: TimePerson) => `/equipe/pessoa/${person.id ?? person.user_id}`;

function PersonRow({
  person,
  member,
  mine,
  decides,
  today,
}: {
  person: TimePerson;
  member: TeamPerson | null;
  mine: "owner" | "admin" | "member";
  decides: boolean;
  today: string;
}) {
  const manages = mine === "owner" || mine === "admin";
  const name = member?.display_name ?? person.name;
  const account = member
    ? `${roleWord(member.role)} · ${t(`function.${member.firm_function}`)}${member.signs ? ` · ${t("team.signs")}` : ""}`
    : person.invitation_until
      ? w("time.invited_until", { day: instantDay(person.invitation_until) })
      : person.email && !person.user_id
        ? w("time.waiting_invite")
        : w("time.no_account");
  return (
    <li className="border-grey-100 flex items-center gap-3 border-t py-3 first:border-t-0 first:pt-0">
      <Avatar name={name} src={member?.photo_file_id ? `/api/arquivos/${member.photo_file_id}` : null} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-text-primary truncate font-semibold">
          {manages ? (
            <Link href={personHref(person)} className="text-text-primary hover:text-primary no-underline">
              {name}
            </Link>
          ) : (
            name
          )}
          {member?.is_me ? <span className="text-text-muted font-normal"> · {t("team.you")}</span> : null}
        </span>
        <span className="text-text-secondary-dark text-sm">{account}</span>
        {bondLine(person, today, manages) || (manages && !person.bond) ? (
          <span className="text-text-muted flex flex-wrap items-center gap-2 text-sm">
            {manages && !person.bond ? (
              <Link href={personHref(person)} className="no-underline">
                <Chip tone="warning">{w("time.bond_none")}</Chip>
              </Link>
            ) : null}
            {bondLine(person, today, manages)}
          </span>
        ) : null}
      </div>
      {member ? (
        <ActsMenu
          label={t("team.menu", { name })}
          icon={MENU_ICON}
          acts={personActs(mine, member, decides)}
          words={menuWords()}
        />
      ) : manages ? (
        <ButtonLink href={personHref(person)} variant="text" size="sm" aria-label={w("time.open", { name })}>
          {w("time.open_short")}
        </ButtonLink>
      ) : null}
    </li>
  );
}

function GoneRow({ person, manages }: { person: TimePerson; manages: boolean }) {
  const kind = person.left_kind
    ? {
        registered: w("time.left_kind.registered"),
        account_removed: w("time.left_kind.account_removed"),
        left_firm: w("time.left_kind.left_firm"),
      }[person.left_kind]
    : null;
  return (
    <li className="border-grey-100 flex flex-col gap-0.5 border-t py-3 first:border-t-0 first:pt-0">
      <span className="text-text-primary font-semibold">
        {manages ? (
          <Link href={personHref(person)} className="text-text-primary hover:text-primary no-underline">
            {person.name}
          </Link>
        ) : (
          person.name
        )}
      </span>
      <span className="text-text-secondary-dark text-sm">
        {[
          person.left_on ? w("time.gone_on", { day: dayWord(person.left_on) }) : null,
          kind,
          person.access_ended_at ? w("time.access_ended", { day: instantDay(person.access_ended_at) }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {manages && person.left_reason ? (
        <span className="text-text-muted text-sm">{w("time.reason", { reason: person.left_reason })}</span>
      ) : null}
    </li>
  );
}

/** Who is going through an admission: admitted to use OneJur and not in it yet, or starting on a day to come. */
const admitting = (person: TimePerson, today: string) =>
  person.id !== null &&
  person.left_on === null &&
  ((person.admitted_on !== null && person.admitted_on > today) || (person.user_id === null && person.email !== null));

/** A name, an address or a title, with no accents and no case, as the search compares them. */
const plain = (text: string | null) =>
  (text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase();

function InvitationRow({ invitation }: { invitation: TeamInvitation }) {
  const fn = invitation.firm_function ? t(`function.${invitation.firm_function}`) : "";
  return (
    <li className="border-grey-100 flex items-center gap-3 border-t py-3 first:border-t-0 first:pt-0">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-text-primary truncate font-semibold">{invitation.email}</span>
        <span className="text-text-muted text-sm">
          {t("team.open_line", {
            role: roleWord(invitation.role),
            function: fn,
            day: DAY.format(invitation.expires_at),
          })}
          {invitation.inviter_name ? ` · ${t("team.open_by", { name: invitation.inviter_name })}` : ""}
        </span>
      </div>
      <ActsMenu
        label={t("team.menu", { name: invitation.email })}
        icon={MENU_ICON}
        acts={[
          {
            key: "revoke",
            label: t("team.revoke"),
            title: t("team.revoke_title", { email: invitation.email }),
            line: t("team.revoke_line"),
            run: revokeAction.bind(null, invitation.invitation_id),
          },
        ]}
        words={menuWords()}
      />
    </li>
  );
}

const CONTACT_CODES = ["attendee_contact", "contact_phone_taken", "contact_goes", "attendee_not_found", "not_allowed"];

function contactWords(): ContactWords {
  const w = tribunaisWords;
  return {
    fix: w("contacts.fix"),
    remove: w("contacts.remove"),
    removeLine: w("contacts.remove_line"),
    confirm: w("contacts.remove_confirm"),
    name: w("contacts.name"),
    phone: w("contacts.phone"),
    save: w("contacts.save"),
    saved: w("contacts.saved"),
    back: t("team.back"),
    working: t("team.working"),
    failed: tribunaisRefusal("failed"),
    errors: Object.fromEntries(CONTACT_CODES.map((code) => [code, tribunaisRefusal(code)])),
  };
}

function contactRows(contacts: HearingContact[]): ContactRow[] {
  return contacts.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    goes:
      c.goes > 0
        ? [
            c.goes === 1
              ? tribunaisWords("contacts.goes_one")
              : tribunaisWords("contacts.goes_many", { count: c.goes }),
            c.next_at ? tribunaisWords("contacts.next", { day: DAY.format(new Date(c.next_at)) }) : null,
          ]
            .filter(Boolean)
            .join(", ")
        : null,
    removable: c.goes === 0,
  }));
}

/** Who goes to a hearing with no account in OneJur (TB-111): only for who looks after the hearings. */
function ContactsCard({ contacts }: { contacts: HearingContact[] }) {
  const w = tribunaisWords;
  return (
    <Card>
      <CardTitle
        icon={<GavelIcon size={22} aria-hidden />}
        aside={contacts.length > 0 ? String(contacts.length) : undefined}
      >
        {w("contacts.title")}
      </CardTitle>
      {contacts.length > 0 ? (
        <ContactsList rows={contactRows(contacts)} words={contactWords()} />
      ) : (
        <EmptyState
          icon={<GavelIcon size={32} aria-hidden />}
          title={w("contacts.empty_title")}
          line={w("contacts.empty_line")}
        />
      )}
    </Card>
  );
}

const VIEWS = TEAM_VIEWS;
type View = (typeof VIEWS)[number] | null;

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string | string[]; busca?: string | string[] }>;
}) {
  const claims = await currentClaims();
  if (!claims) return null;
  const params = await searchParams;
  const asked = typeof params.ver === "string" ? params.ver : null;
  const view: View = (VIEWS as readonly string[]).includes(asked ?? "") ? (asked as View) : null;
  // The search travels in the request: the address holds only its mark, the words a short cookie of /equipe.
  const query =
    params.busca === TEAM_SEARCH_MARK
      ? ((await cookies()).get(TEAM_SEARCH_COOKIE)?.value ?? "").trim().slice(0, TEAM_SEARCH_MAX)
      : "";
  const [read, time, contacts] = await Promise.all([
    readTeam(claims).catch(() => null),
    readTime(claims).catch(() => null),
    readHearingContacts(claims).catch(() => null),
  ]);
  const frame = time?.viewer.ok ? time.frame : null;
  const header = <PageHeader title={t("team.title")} hint={t("team.hint")} aside={<LiveLine words={liveWords()} />} />;
  if (!read || !read.viewer.ok || !read.viewer.role || !time || !frame) {
    return (
      <>
        {header}
        <CardFailed what={t("team.what")} />
      </>
    );
  }
  const mine = read.viewer.role;
  const manages = mine === "owner" || mine === "admin";
  const { seats, people, invitations } = read;
  // Who decides for the firm (parity ID-016): a sócio, or who manages it where nobody is one.
  const decides =
    read.viewer.firm_function === "socio" || (manages && !people.some((p) => p.firm_function === "socio"));
  const used = seats ? seats.members + seats.invitations : people.length;
  const full = seats?.seats_max != null && used >= seats.seats_max;
  const today = frame.today;
  const members = new Map(people.map((person) => [person.user_id, person]));
  const found = (person: TimePerson) =>
    !query || [person.name, person.email, person.job_title].some((text) => plain(text).includes(plain(query)));
  const gone = time.people.filter((p) => p.left_on !== null && p.left_on <= today);
  const present = time.people.filter((p) => !(p.left_on !== null && p.left_on <= today));
  const listed = (view === "admissoes" ? present.filter((p) => admitting(p, today)) : present).filter(found);
  const goneListed = gone.filter(found);
  const showPeople = view === null || view === "admissoes";
  const showGone = view === null || view === "saidas";
  return (
    <>
      {header}
      <EquipeTabs current="time" frame={frame} vagas={frame.hiring} />
      <section className="grid gap-4 sm:grid-cols-3">
        <NumberCard title={t("team.people")} value={frame.people} href="/equipe" />
        {manages ? (
          <NumberCard title={w("time.numbers.invitations")} value={frame.invitations} href="/equipe?ver=convites" />
        ) : null}
        <NumberCard title={w("time.numbers.admissions")} value={frame.admissions} href="/equipe?ver=admissoes" />
      </section>
      {manages ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {seats ? (
            <p className="text-text-secondary-dark text-sm">
              {seats.seats_max != null
                ? t("team.seats", { used, max: seats.seats_max, plan: seats.plan_name })
                : t("team.seats_free", { used, plan: seats.plan_name })}
            </p>
          ) : (
            <span />
          )}
          <span className="flex flex-wrap gap-2">
            <ButtonLink href="/equipe/admitir">{w("time.admit")}</ButtonLink>
            {full ? null : (
              <ButtonLink href="/equipe/convidar" variant="outline">
                {t("team.invite")}
              </ButtonLink>
            )}
          </span>
        </div>
      ) : null}
      {manages && full ? <Notice tone="warning">{t("team.seats_full")}</Notice> : null}
      {view !== "convites" ? (
        <form action={searchTeamAction} className="flex flex-wrap items-end gap-3">
          {view ? <input type="hidden" name="ver" value={view} /> : null}
          <Field name="busca" type="search" label={w("time.search_label")} defaultValue={query} maxLength={80} />
          <Button type="submit" variant="outline">
            {w("time.search_go")}
          </Button>
          {query || view ? (
            <ButtonLink href="/equipe" variant="text">
              {query ? w("time.search_clear") : w("time.view_all")}
            </ButtonLink>
          ) : null}
        </form>
      ) : null}
      {showPeople ? (
        <Card>
          <CardTitle
            icon={<UsersThreeIcon size={22} aria-hidden />}
            hint={w("time.people_hint")}
            aside={t("team.people_count", { count: listed.length })}
          >
            {view === "admissoes" ? w("time.view.admissoes") : w("time.people")}
          </CardTitle>
          {listed.length > 0 ? (
            <ul className="flex flex-col">
              {listed.map((person) => (
                <PersonRow
                  key={person.id ?? person.user_id}
                  person={person}
                  member={person.member && person.user_id ? (members.get(person.user_id) ?? null) : null}
                  mine={mine}
                  decides={decides}
                  today={today}
                />
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<UsersThreeIcon size={32} aria-hidden />}
              title={
                query
                  ? w("time.empty_title")
                  : view === "admissoes"
                    ? w("time.empty_admissions")
                    : w("time.empty_people")
              }
              line={query ? w("time.empty_line") : undefined}
            />
          )}
        </Card>
      ) : null}
      {view === "convites" && manages && invitations.length === 0 ? (
        <Card>
          <EmptyState
            icon={<EnvelopeSimpleIcon size={32} aria-hidden />}
            title={w("time.empty_invitations")}
            action={
              full ? undefined : (
                <ButtonLink href="/equipe/convidar" variant="outline" className="self-start">
                  {t("team.invite")}
                </ButtonLink>
              )
            }
          />
        </Card>
      ) : null}
      {(view === null || view === "convites") && manages && invitations.length > 0 ? (
        <Card>
          <CardTitle icon={<EnvelopeSimpleIcon size={22} aria-hidden />} aside={String(invitations.length)}>
            {t("team.open")}
          </CardTitle>
          <ul className="flex flex-col">
            {invitations.map((invitation) => (
              <InvitationRow key={invitation.invitation_id} invitation={invitation} />
            ))}
          </ul>
        </Card>
      ) : null}
      {view === "saidas" && goneListed.length === 0 ? (
        <Card>
          <EmptyState
            icon={<SignOutIcon size={32} aria-hidden />}
            title={query ? w("time.empty_title") : w("time.empty_gone")}
            line={query ? w("time.empty_line") : undefined}
          />
        </Card>
      ) : null}
      {showGone && goneListed.length > 0 ? (
        <Card>
          <CardTitle icon={<SignOutIcon size={22} aria-hidden />} aside={String(goneListed.length)}>
            {w("time.gone")}
          </CardTitle>
          <ul className="flex flex-col">
            {goneListed.map((person) => (
              <GoneRow key={person.id ?? person.user_id} person={person} manages={manages} />
            ))}
          </ul>
        </Card>
      ) : null}
      {view === null && contacts ? <ContactsCard contacts={contacts} /> : null}
      <LiveTopics topics={["equipe", "cobranca"]} />
    </>
  );
}
