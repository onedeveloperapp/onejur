// What the Time's panels share (parity TR-061 to TR-063): the body of the admission and the body of a person (the bond
// and the exit), read when shown, for who manages the team; anybody else is told in words whose they are. Each opens in
// the side panel over the Time (@gaveta) and by its own address.
import {
  admissionReadingWords,
  bondOptions,
  bondWord,
  cpfWhole,
  dayWord,
  instantDay,
  pessoasRefusals,
  readTime,
  t as w,
  type TimePerson,
} from "../../../../domains/equipe/index.ts";
import { cache } from "react";
import { AdmitForm, BondForm, ExitForm } from "../../../../domains/equipe/client.pessoas.ts";
import { readTeam } from "../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { SectionTitle } from "../../../../ui/card.tsx";
import { Skeleton } from "../../../../ui/skeleton.tsx";
import { functionOptions } from "./team-parts.tsx";
import {
  admitAction,
  exitAction,
  finishTeamFileAction,
  readAdmissionAction,
  savePersonAction,
  startTeamFileAction,
} from "./pessoas-actions.ts";

/** The admission, for who manages the team: the document first, the invitation with it. */
export async function AdmitBody() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readTime(claims).catch(() => null);
  const frame = read?.viewer.ok ? read.frame : null;
  // Everything is decided before the first element: the copy rules read the text between two tags as copy.
  if (frame === null) return <CardFailed what={w("time.admit_title")} className="border-0 p-0" />;
  if (frame.manages === false) return <Notice tone="warning">{w("time.not_manager")}</Notice>;
  return (
    <AdmitForm
      today={frame.today}
      choices={{ bonds: bondOptions(), centers: read?.centers ?? [], functions: functionOptions() }}
      words={{
        reading: admissionReadingWords(),
        read: w("time.admit_read"),
        notAdmission: w("time.admit_not_admission"),
        note: w("time.admit_note", { note: "{note}" }),
        hand: w("time.admit_hand"),
        name: w("time.field.name"),
        cpf: w("time.field.cpf"),
        cpfInvalid: w("pessoas.error.cpf"),
        jobTitle: w("time.field.job_title"),
        bond: w("time.field.bond"),
        center: w("time.field.cost_center"),
        centerNone: w("time.field.cost_center_none"),
        admittedOn: w("time.field.admitted_on"),
        uses: w("time.field.uses"),
        usesHint: w("time.field.uses_hint"),
        email: w("time.field.email"),
        fn: w("time.field.function"),
        choose: w("time.field.choose"),
        readMark: w("time.read_mark"),
        save: w("time.admit_save"),
        saving: w("time.admit_saving"),
        done: w("time.admitted", { name: "{name}" }),
        invited: w("time.admitted_invited", { email: "{email}" }),
        pops: w("time.admitted_pops"),
        copy: w("time.copy"),
        copied: w("time.copied"),
        another: w("time.admit_another"),
        failed: w("error.failed"),
        errors: pessoasRefusals(),
      }}
      actions={{
        read: { start: startTeamFileAction, finish: finishTeamFileAction, request: readAdmissionAction },
        admit: admitAction,
      }}
    />
  );
}

/** The person a panel opens: their row of the Time, or their account while the Time has no row of them. */
function personOf(people: TimePerson[], id: string): TimePerson | null {
  return people.find((p) => p.id === id) ?? people.find((p) => p.id === null && p.user_id === id) ?? null;
}

/**
 * The name of a person of the Time, for the title of their own page and its tab (read once a request); null when the
 * Time cannot be read.
 */
export const personName = cache(async (id: string): Promise<string | null> => {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readTime(claims).catch(() => null);
  return read?.viewer.ok ? (personOf(read.people, id)?.name ?? null) : null;
});

/**
 * A person of the Time: what the Time says of them, the bond and, while none is registered, the exit. `named`: the
 * page's title already says the name, so the body does not say it again.
 */
export async function PersonBody({ id, named = false }: { id: string; named?: boolean }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const [read, team] = await Promise.all([readTime(claims).catch(() => null), readTeam(claims).catch(() => null)]);
  const frame = read?.viewer.ok ? read.frame : null;
  // Everything is decided before the first element: the copy rules read the text between two tags as copy.
  const person = read && frame ? personOf(read.people, id) : null;
  // The exit is offered only where the database would take it (TR-063): never the titular, and the exit of who
  // manages only by the titular; the role is the account's, read from the firm's members.
  const role = person?.user_id ? (team?.people.find((p) => p.user_id === person.user_id)?.role ?? null) : null;
  const held =
    role === "owner"
      ? "owner_cannot_leave"
      : role === "admin" && read?.viewer.role !== "owner"
        ? "only_owner_changes_managers"
        : null;
  const self = typeof person?.user_id === "string" && person.user_id === read?.viewer.user_id;
  if (read === null || frame === null) return <CardFailed what={w("time.bond_title")} className="border-0 p-0" />;
  if (person === null) return <Notice tone="warning">{w("time.person_not_found")}</Notice>;
  const manages = frame.manages;
  const key = person.id ?? person.user_id ?? id;
  const errors = pessoasRefusals();
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        {named ? null : <p className="text-text-primary text-lg font-bold">{person.name}</p>}
        <p className="text-text-secondary-dark text-sm">
          {[
            person.bond ? bondWord(person.bond) : w("time.bond_none"),
            manages && cpfWhole(person.cpf) ? w("time.cpf", { cpf: cpfWhole(person.cpf) ?? "" }) : null,
            person.admitted_on ? w("time.since", { day: dayWord(person.admitted_on) }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {manages && person.file_id ? (
          <a className="text-primary self-start text-sm font-semibold" href={`/api/arquivos/${person.file_id}`}>
            {w("time.document")}
          </a>
        ) : null}
      </div>
      {!manages ? <Notice tone="info">{w("time.not_manager")}</Notice> : null}
      {manages ? (
        <section className="flex flex-col gap-3">
          <SectionTitle>{w("time.bond_title")}</SectionTitle>
          <BondForm
            person={{
              id: key,
              hasAccount: person.user_id !== null,
              name: person.name,
              bond: person.bond,
              job_title: person.job_title,
              cost_center_id: person.cost_center_id,
              cpf: person.cpf,
              admitted_on: person.admitted_on,
            }}
            bonds={bondOptions()}
            centers={read.centers}
            words={{
              bond: w("time.field.bond"),
              jobTitle: w("time.field.job_title"),
              center: w("time.field.cost_center"),
              centerNone: w("time.field.cost_center_none"),
              cpf: w("time.field.cpf"),
              cpfInvalid: w("pessoas.error.cpf"),
              admittedOn: w("time.field.admitted_on"),
              name: w("time.field.name"),
              choose: w("time.field.choose"),
              save: w("time.bond_save"),
              saving: w("time.bond_saving"),
              saved: w("time.bond_saved"),
              failed: w("error.failed"),
              errors,
            }}
            save={savePersonAction}
          />
        </section>
      ) : null}
      {manages ? (
        <section className="flex flex-col gap-3">
          <SectionTitle>{w("time.exit_title")}</SectionTitle>
          {person.left_on ? (
            <p className="text-text-secondary-dark text-sm">
              {[
                w("time.exit_registered", { day: dayWord(person.left_on) }),
                person.access_ended_at
                  ? w("time.access_ended", { day: instantDay(person.access_ended_at) })
                  : person.user_id
                    ? w("time.access_ends", { day: dayWord(person.left_on) })
                    : null,
                person.left_reason ? w("time.reason", { reason: person.left_reason }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : self ? (
            <p className="text-text-secondary-dark text-sm">{w("pessoas.error.use_leave")}</p>
          ) : held ? (
            <p className="text-text-secondary-dark text-sm">{w(`pessoas.error.${held}`)}</p>
          ) : (
            <ExitForm
              person={key}
              name={person.name}
              hasAccount={person.user_id !== null}
              today={frame.today}
              words={{
                lead: w("time.exit_lead"),
                open: w("time.exit_save"),
                day: w("time.exit_day"),
                dayMissing: w("time.exit_day_missing"),
                reason: w("time.exit_reason"),
                reasonHint: w("time.exit_reason_hint"),
                save: w("time.exit_save"),
                saving: w("time.exit_saving"),
                confirmTitle: w("time.exit_confirm_title", { name: "{name}" }),
                accessNow: w("time.exit_access_now", { name: "{name}" }),
                accessOn: w("time.exit_access_on", { name: "{name}", day: "{day}" }),
                pops: w("time.exit_pops"),
                final: w("time.exit_final"),
                back: w("time.exit_back"),
                done: w("time.exit_done"),
                access: w("time.exit_done_access", { day: "{day}" }),
                failed: w("error.failed"),
                errors,
              }}
              exit={exitAction}
            />
          )}
        </section>
      ) : null}
    </div>
  );
}

export function PanelSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <Skeleton className="h-[18px] w-64" />
      <Skeleton className="h-11 rounded-md" />
      <Skeleton className="h-11 rounded-md" />
      <Skeleton className="h-11 rounded-md" />
    </div>
  );
}
