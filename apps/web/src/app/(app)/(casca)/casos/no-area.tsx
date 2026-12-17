// What a firm with no area reads wherever a case would be opened or a portfolio brought (the product rule "settle every
// prerequisite before the step that needs it", and "each setting has one home"): one text, naming the step of the
// firm's setup where the areas are said, and, to who manages the firm account, the way there; the others are told who
// says them. Never a dead end, and never a second name for the same place.
import { casesWords as t } from "../../../../domains/casos/index.ts";
import { ButtonLink } from "../../../../ui/button.tsx";

export const AREAS_STEP = "/configurar?passo=operacao";

/** Whether the role of a viewer manages the firm account (who says the areas). */
export function managesFirm(role: string | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

export function NoAreaLine({ manages }: { manages: boolean }) {
  return (
    <div className="flex flex-col items-start gap-2.5">
      <p className="text-text-secondary-dark text-sm">{t(manages ? "areas.none_line" : "areas.none_others")}</p>
      {manages ? (
        <ButtonLink href={AREAS_STEP} variant="outline" size="sm">
          {t("areas.say")}
        </ButtonLink>
      ) : null}
    </div>
  );
}
