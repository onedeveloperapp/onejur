// The team (parity ID-016, ID-017, ID-019): who is in the firm, the role of each in the account and their function in
// the work, for every person of the firm; who manages it invites (the panel at /equipe/convidar), sees the seats and
// the open invitations, and changes the team through each row's "⋯", only with the acts the person may take; who looks
// after the hearings also sees who goes to them with no account (TB-111).
import { DotsThreeIcon, UsersThreeIcon, EnvelopeSimpleIcon, GavelIcon } from "@phosphor-icons/react/ssr";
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
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { say } from "../../../../ui/words.ts";
import { ActsMenu, type ActsWords, type MenuAct } from "../../../../ui/acts-menu.tsx";
import {
  removeAction,
  revokeAction,
  setFunctionAction,
  setRoleAction,
  setSignerAction,
  transferAction,
} from "./actions.ts";
import { ContactsList, type ContactRow, type ContactWords } from "./contacts-card.tsx";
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

function PersonRow({
  person,
  mine,
  decides,
}: {
  person: TeamPerson;
  mine: "owner" | "admin" | "member";
  decides: boolean;
}) {
  const name = person.display_name ?? t("team.no_name");
  return (
    <li className="border-grey-100 flex items-center gap-3 border-t py-3 first:border-t-0 first:pt-0">
      <Avatar name={name} src={person.photo_file_id ? `/api/arquivos/${person.photo_file_id}` : null} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-text-primary truncate font-semibold">
            {name}
            {person.is_me ? <span className="text-text-muted font-normal"> · {t("team.you")}</span> : null}
          </span>
          {person.email ? <span className="text-text-muted truncate text-sm">{person.email}</span> : null}
        </div>
        <span className="text-text-secondary-dark text-sm sm:text-right">
          {roleWord(person.role)} · {t(`function.${person.firm_function}`)}
          {person.signs ? ` · ${t("team.signs")}` : null}
        </span>
      </div>
      <ActsMenu
        label={t("team.menu", { name })}
        icon={MENU_ICON}
        acts={personActs(mine, person, decides)}
        words={menuWords()}
      />
    </li>
  );
}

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

export default async function TeamPage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const [read, contacts] = await Promise.all([
    readTeam(claims).catch(() => null),
    readHearingContacts(claims).catch(() => null),
  ]);
  const header = <PageHeader title={t("team.title")} hint={t("team.hint")} aside={<LiveLine words={liveWords()} />} />;
  if (!read || !read.viewer.ok || !read.viewer.role) {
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
  return (
    <>
      {header}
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
          {full ? null : <ButtonLink href="/equipe/convidar">{t("team.invite")}</ButtonLink>}
        </div>
      ) : null}
      {manages && full ? <Notice tone="warning">{t("team.seats_full")}</Notice> : null}
      <Card>
        <CardTitle
          icon={<UsersThreeIcon size={22} aria-hidden />}
          aside={t("team.people_count", { count: people.length })}
        >
          {t("team.people")}
        </CardTitle>
        <ul className="flex flex-col">
          {people.map((person) => (
            <PersonRow key={person.user_id} person={person} mine={mine} decides={decides} />
          ))}
        </ul>
      </Card>
      {manages && invitations.length > 0 ? (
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
      {contacts ? <ContactsCard contacts={contacts} /> : null}
      <LiveTopics topics={["equipe", "cobranca"]} />
    </>
  );
}
