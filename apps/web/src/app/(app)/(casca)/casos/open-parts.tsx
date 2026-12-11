// The body of "Abrir um caso à mão" (parity CA-001), shared by the side panel over /casos and the page at /casos/novo:
// what the case may be of (only what the firm has), read now, and the form that starts from the documents.
import { casesRefusals, casesWords as t, readCaseChoices } from "../../../../domains/casos/index.ts";
import { readingWords } from "../../../../domains/ia/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { Skeleton } from "../../../../ui/skeleton.tsx";
import { OpenForm } from "./open-form.tsx";

const CODES = [
  "area_not_found",
  "module_not_given",
  "cpf_invalid",
  "person_name_invalid",
  "birth_date_invalid",
  "note_too_long",
] as const;

export async function OpenBody() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readCaseChoices(claims).catch(() => null);
  const readable = read?.viewer.ok === true;
  const choices = (read?.choices ?? []).map((c) => ({ value: c.area_id, label: c.name }));
  const reading = readingWords();
  if (!readable) return <CardFailed what={t("case.what")} className="border-0 p-0" />;
  if (choices.length === 0) return <Notice tone="warning">{t("open.no_area")}</Notice>;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-text-secondary-dark text-sm">{t("open.lead")}</p>
      <OpenForm
        choices={choices}
        words={{
          area: t("open.area"),
          choose: t("open.choose"),
          person: t("open.person"),
          fields: {
            full_name: t("open.full_name"),
            cpf: t("open.cpf"),
            birth_date: t("open.birth_date"),
            nationality: t("open.nationality"),
            email: t("open.email"),
            phone: t("open.phone"),
            postal_code: t("open.postal_code"),
            street: t("open.street"),
            address_number: t("open.address_number"),
            complement: t("open.complement"),
            district: t("open.district"),
            city: t("open.city"),
            uf: t("open.uf"),
          },
          cpfHint: t("open.cpf_hint"),
          cpfInvalid: t("error.cpf_invalid"),
          note: t("open.note"),
          noteHint: t("open.note_hint"),
          send: t("open.send"),
          sending: t("open.sending"),
          readMark: t("open.read_mark"),
          byHand: t("open.by_hand"),
          identity: { ...reading, choose: t("open.read_identity"), lead: t("open.read_identity_lead") },
          address: { ...reading, choose: t("open.read_address"), lead: t("open.read_address_lead") },
          filled: t("open.read_filled", { fields: "{fields}" }),
          notMatch: t("open.read_not_match"),
          nothing: t("open.read_nothing"),
          said: {
            full_name: t("open.field.full_name"),
            cpf: t("open.field.cpf"),
            birth_date: t("open.field.birth_date"),
            nationality: t("open.field.nationality"),
            address: t("open.field.address"),
          },
          errors: casesRefusals(CODES),
          failed: t("error.failed"),
        }}
      />
    </div>
  );
}

export function OpenSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <Skeleton className="h-[18px] w-64" />
      <Skeleton className="h-11 rounded-md" />
      <Skeleton className="h-11 rounded-md" />
      <Skeleton className="h-11 rounded-md" />
    </div>
  );
}
