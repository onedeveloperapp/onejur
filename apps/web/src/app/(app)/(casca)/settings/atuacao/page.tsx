// Atuação profissional (parity ID-020): the person's registrations at the bar, the principal first, each taken out in
// the "⋯" of its row; a new one is added in the side panel. By the principal the firm's pieces and the power of
// attorney say for which bar the lawyer signs.
import { DotsThreeIcon, IdentificationCardIcon } from "@phosphor-icons/react/ssr";
import { formatOab } from "@onejur/fields";
import {
  identityRefusal,
  identityWords as t,
  readPractice,
  type BarRegistration,
} from "../../../../../domains/identidade/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu, type ActsWords } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { removeRegistrationAction } from "./actions.ts";
import { kindWord, refusals } from "./practice-parts.tsx";

export const metadata = { title: t("settings.practice") };

const MENU_ICON = <DotsThreeIcon size={22} weight="bold" aria-hidden />;

function menuWords(): ActsWords {
  return {
    back: t("settings.back"),
    confirm: t("settings.confirm"),
    save: t("settings.save"),
    working: t("settings.working"),
    failed: identityRefusal("failed"),
    errors: refusals(),
  };
}

function Row({ registration }: { registration: BarRegistration }) {
  const oab = formatOab(registration);
  return (
    <li className="border-grey-100 flex items-center gap-3 border-t py-3 first:border-t-0 first:pt-0">
      <span className="text-text-primary min-w-0 flex-1 truncate font-semibold">{oab}</span>
      <Chip tone={registration.kind === "principal" ? "primary" : "neutral"}>{kindWord(registration.kind)}</Chip>
      <ActsMenu
        label={t("practice.menu", { oab })}
        icon={MENU_ICON}
        acts={[
          {
            key: "remove",
            label: t("practice.remove"),
            title: t("practice.remove_title", { oab }),
            line: t("practice.remove_line"),
            run: removeRegistrationAction.bind(null, registration.id),
          },
        ]}
        words={menuWords()}
      />
    </li>
  );
}

export default async function PracticePage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readPractice(claims).catch(() => null);
  const add = <ButtonLink href="/settings/atuacao/incluir">{t("practice.add")}</ButtonLink>;
  const some = (read?.viewer.ok && read.registrations.length > 0) === true;
  const header = <PageHeader title={t("settings.practice")} hint={t("practice.hint")} aside={some ? add : undefined} />;
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed title={t("practice.oab")} what={t("practice.what")} />
      </>
    );
  }
  const lawyer = read.viewer.firm_function === "socio" || read.viewer.firm_function === "advogado";
  return (
    <>
      {header}
      <Card>
        <CardTitle icon={<IdentificationCardIcon size={22} aria-hidden />}>{t("practice.oab")}</CardTitle>
        {!some ? (
          <EmptyState
            icon={<IdentificationCardIcon size={32} aria-hidden />}
            title={t("practice.empty")}
            line={lawyer ? t("practice.empty_lawyer") : t("practice.empty_other")}
            action={add}
          />
        ) : (
          <ul className="flex flex-col">
            {read.registrations.map((registration) => (
              <Row key={registration.id} registration={registration} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
