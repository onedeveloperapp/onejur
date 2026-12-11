// "Seus dados" (parity ID-A13; D10): what OneJur keeps of the person, to take away, and the request to delete the
// account, with what goes with it said before. The same cards for who is in a firm (the settings) and who is in none.
import { DownloadSimpleIcon, TrashIcon } from "@phosphor-icons/react/ssr";
import {
  identityDay as day,
  identityRefusal,
  identityRefusals,
  identityWords as t,
  type MyDataRequest,
} from "../../domains/identidade/index.ts";
import { ConfirmButton, type ActsWords } from "../../ui/acts-menu.tsx";
import { ButtonLink } from "../../ui/button.tsx";
import { Card, CardTitle } from "../../ui/card.tsx";
import { Notice } from "../../ui/notice.tsx";
import { askMyDeletionAction, withdrawMyDeletionAction } from "../actions/my-data.ts";
import { ExportButton } from "./export-button.tsx";

const CODES = ["owner_transfers_first", "act_operator", "deletion_note_invalid"] as const;
const FILE_DAY = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", dateStyle: "short" });

function actsWords(): ActsWords {
  return {
    back: t("settings.back"),
    confirm: t("settings.confirm"),
    save: t("settings.save"),
    working: t("settings.working"),
    failed: identityRefusal("failed"),
    errors: identityRefusals(CODES),
  };
}

function goesWith(data: MyDataRequest): string | null {
  if (!data.firm) return null;
  return t(data.goes ? "data.deletion_goes" : "data.deletion_stays", { firm: data.firm });
}

function Deletion({ data }: { data: MyDataRequest }) {
  const line = "text-text-secondary-dark text-sm";
  const { request } = data;
  if (request?.state === "open") {
    return (
      <>
        <Notice tone="info">
          {t("data.open", { day: day(new Date(request.asked_at)), due: day(new Date(request.due_at)) })}
        </Notice>
        <ConfirmButton
          className="self-start"
          act={{
            key: "withdraw-deletion",
            label: t("data.withdraw"),
            title: t("data.withdraw_title"),
            line: t("data.withdraw_line"),
            confirm: t("data.withdraw"),
            run: withdrawMyDeletionAction,
          }}
          words={actsWords()}
        />
      </>
    );
  }
  const goes = goesWith(data);
  return (
    <>
      {request?.answer && request.closed_at ? (
        <Notice tone="info">
          {t("data.declined", { day: day(new Date(request.closed_at)), answer: request.answer })}
        </Notice>
      ) : null}
      {data.owns_others ? (
        <>
          <p className={line}>{t("data.deletion_owner", { firm: data.firm ?? "" })}</p>
          <ButtonLink href="/equipe" variant="outline" className="self-start">
            {t("data.deletion_team")}
          </ButtonLink>
        </>
      ) : (
        <>
          <p className={line}>{[t("data.deletion_line", { days: data.days }), goes].filter(Boolean).join(" ")}</p>
          <ConfirmButton
            className="self-start"
            act={{
              key: "ask-deletion",
              label: t("data.ask"),
              title: t("data.ask_title"),
              line: [goes, t("data.ask_line")].filter(Boolean).join(" "),
              confirm: t("data.ask"),
              note: { label: t("data.ask_note"), minLength: 0, maxLength: 600 },
              run: askMyDeletionAction,
            }}
            words={actsWords()}
          />
        </>
      )}
    </>
  );
}

export function PersonalData({ data }: { data: MyDataRequest }) {
  return (
    <>
      <Card>
        <CardTitle icon={<DownloadSimpleIcon size={22} aria-hidden />}>{t("data.export_title")}</CardTitle>
        <p className="text-text-secondary-dark text-sm">{t("data.export_line")}</p>
        <ExportButton
          name={`meus-dados-${FILE_DAY.format(new Date())}.json`}
          words={{
            go: t("data.export"),
            going: t("data.exporting"),
            done: t("data.exported"),
            failed: identityRefusal("failed"),
            errors: identityRefusals(),
          }}
        />
      </Card>
      <Card>
        <CardTitle icon={<TrashIcon size={22} aria-hidden />}>{t("data.deletion_title")}</CardTitle>
        <Deletion data={data} />
      </Card>
    </>
  );
}
