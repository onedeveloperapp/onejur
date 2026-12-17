// What the page of "Atuação profissional" and its side panel share (parity ID-020): the kinds
// of a registration, the words of the refusals, the body of the panel, read when it opens, and the line the card of
// the registrations says once the panel added one.
import { UFS } from "@onejur/fields";
import {
  identityRefusal,
  identityRefusals,
  identityWords as t,
  readPractice,
} from "../../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Skeleton } from "../../../../../ui/skeleton.tsx";
import { SAVED } from "../saved-ids.ts";
import { SavedNote } from "../saved-note.tsx";
import { AddRegistrationForm } from "./add-form.tsx";

export const REFUSALS = [
  "registration_invalid",
  "state_already_registered",
  "principal_already_registered",
  "registration_in_use",
  "registration_not_found",
  "invalid",
  "no_session",
] as const;

export function refusals(): Record<string, string> {
  return identityRefusals(REFUSALS);
}

export function kindWord(kind: "principal" | "suplementar"): string {
  return kind === "principal" ? t("practice.kind.principal") : t("practice.kind.suplementar");
}

/** "Inscrição incluída.", said on the card of the registrations once the panel added one. */
export function RegistrationSaved() {
  return <SavedNote id={SAVED.registration} text={t("practice.added")} />;
}

export async function AddRegistrationBody({ inPanel }: { inPanel: boolean }) {
  const claims = await currentClaims();
  const read = claims ? await readPractice(claims).catch(() => null) : null;
  if (!read || !read.viewer.ok) return <CardFailed what={t("practice.what")} className="border-0 p-0" />;
  const hasPrincipal = read.registrations.some((r) => r.kind === "principal");
  return (
    <AddRegistrationForm
      ufs={UFS.map((uf) => ({ value: uf, label: uf }))}
      kinds={(["principal", "suplementar"] as const).map((kind) => ({ value: kind, label: kindWord(kind) }))}
      kind={hasPrincipal ? "suplementar" : "principal"}
      inPanel={inPanel}
      words={{
        uf: t("practice.field_uf"),
        number: t("practice.field_number"),
        kind: t("practice.field_kind"),
        choose: t("settings.choose"),
        add: t("practice.add"),
        adding: t("practice.adding"),
        failed: identityRefusal("failed"),
        errors: refusals(),
      }}
    />
  );
}

export function AddRegistrationSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <Skeleton className="h-11 rounded-md" />
      <Skeleton className="h-11 rounded-md" />
      <Skeleton className="h-11 rounded-md" />
      <Skeleton className="h-11 w-40 rounded-md" />
    </div>
  );
}
