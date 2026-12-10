// The team (parity ID-016, ID-017, ID-019): who is in the firm, the role of each in the account and their function in
// the work, for every person of the firm; who manages it invites (the panel at /equipe/convidar), sees the seats and
// the open invitations, and changes the team through each row's "⋯", only with the acts the person may take.
import { DotsThreeIcon, UsersThreeIcon, EnvelopeSimpleIcon } from "@phosphor-icons/react/ssr";
import {
  identityRefusal,
  identityWords as t,
  readTeam,
  teamActions,
  type TeamInvitation,
  type TeamPerson,
} from "../../../../domains/identidade/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { Avatar } from "../../../../ui/avatar.tsx";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { LiveLine } from "../../../../ui/live-line.tsx";
import { liveWords } from "../../../../ui/live-words.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { say } from "../../../../ui/words.ts";
import {
  leaveAction,
  removeAction,
  revokeAction,
  setFunctionAction,
  setRoleAction,
  transferAction,
} from "./actions.ts";
import { TeamMenu, type TeamAct, type TeamMenuWords } from "./team-menu.tsx";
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
] as const;

function menuWords(): TeamMenuWords {
  return {
    back: t("team.back"),
    confirm: t("team.confirm"),
    save: t("team.save"),
    working: t("team.working"),
    failed: identityRefusal("failed"),
    errors: refusals(ACT_CODES),
  };
}

function personActs(mine: "owner" | "admin" | "member", person: TeamPerson): TeamAct[] {
  const may = teamActions(mine, person);
  const name = person.display_name ?? t("team.no_name");
  const acts: TeamAct[] = [];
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
  if (may.leave) {
    acts.push({
      key: "leave",
      label: t("team.leave"),
      title: t("team.leave_title"),
      line: t("team.leave_line"),
      run: leaveAction,
    });
  }
  return acts;
}

const MENU_ICON = <DotsThreeIcon size={22} weight="bold" aria-hidden />;

function PersonRow({ person, mine }: { person: TeamPerson; mine: "owner" | "admin" | "member" }) {
  const name = person.display_name ?? t("team.no_name");
  return (
    <li className="border-grey-100 flex items-center gap-3 border-t py-3 first:border-t-0 first:pt-0">
      <Avatar name={name} />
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
        </span>
      </div>
      <TeamMenu label={t("team.menu", { name })} icon={MENU_ICON} acts={personActs(mine, person)} words={menuWords()} />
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
      <TeamMenu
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

export default async function TeamPage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readTeam(claims).catch(() => null);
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
            <PersonRow key={person.user_id} person={person} mine={mine} />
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
      <LiveTopics topics={["equipe", "cobranca"]} />
    </>
  );
}
