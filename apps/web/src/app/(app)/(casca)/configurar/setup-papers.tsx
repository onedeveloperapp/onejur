// The papers the client signs (parity CA-047, IA-055), in the setup's step "Assinatura", read by itself: the power of
// attorney and the fee contract, each saying what OneJur writes it from (the firm's own default model, or for the power
// of attorney the platform's text; the contract is only ever the firm's, and with none the client gets none), and the
// library's own panel to send the firm's paper in Word or PDF, which OneJur turns into the model, asking in place what
// only the firm knows. The panel holds no form of its own, so it sits in the step's form; its links to the library are
// left out, since a setup sends nobody away.
import { identityWords as t } from "../../../../domains/identidade/index.ts";
import { readLibrary, type FirmModel } from "../../../../domains/biblioteca/index.ts";
import type { Claims } from "../../../../infra/db.ts";
import { Notice } from "../../../../ui/notice.tsx";
import { ImportPanel } from "../biblioteca/import-panel.tsx";
import { importsShown, importWords } from "../biblioteca/import-words.ts";
import { documentWords } from "../biblioteca/modelos/words.ts";

const SIGNED = ["procuracao", "contrato"] as const;

/** The firm's default model a paper is written from: the general one, else a module's; never one narrowed to an area. */
const defaultOf = (models: FirmModel[], document: string) =>
  models
    .filter((m) => m.document === document && m.is_default && !m.area_id && !m.problem)
    .sort((a, b) => Number(a.module_key !== null) - Number(b.module_key !== null))[0] ?? null;

export async function SetupPapers({ claims }: { claims: Claims }) {
  const read = await readLibrary(claims, null).catch(() => null);
  const models = read?.viewer.ok ? read.models : null;
  if (!models) return <Notice tone="error">{t("setup.papers_failed")}</Notice>;
  const poa = defaultOf(models.firm, "procuracao");
  const contract = defaultOf(models.firm, "contrato");
  const imports = (read?.imports ?? []).filter((request) =>
    (SIGNED as readonly string[]).includes(request.expected ?? request.proposal?.document ?? ""),
  );
  const rows = [
    {
      key: "procuracao",
      name: t("setup.papers_poa"),
      state: poa ? t("setup.papers_firm_model", { name: poa.name }) : t("setup.papers_poa_platform"),
    },
    {
      key: "contrato",
      name: t("setup.papers_contract"),
      state: contract ? t("setup.papers_firm_model", { name: contract.name }) : t("setup.papers_contract_none"),
    },
  ];
  return (
    <section className="flex flex-col gap-3" aria-labelledby="passo-papeis">
      <h3 id="passo-papeis" className="text-text-primary m-0 text-base font-bold">
        {t("setup.papers_title")}
      </h3>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map((row) => (
          <li
            key={row.key}
            className="border-grey-100 flex flex-col gap-1 border-b pb-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3"
          >
            <span className="text-text-primary text-sm font-semibold">{row.name}</span>
            <span className="text-text-secondary-dark text-sm">{row.state}</span>
          </li>
        ))}
      </ul>
      <ImportPanel
        requests={importsShown(imports, models, "").map((request) => ({ ...request, modelHref: null }))}
        documents={SIGNED.map((value) => ({ value, label: documentWords(value) ?? value }))}
        module={null}
        initialExpected=""
        canWrite={models.can_write && models.firm.length < models.max}
        words={{ ...importWords(), lead: t("setup.papers_lead") }}
      />
    </section>
  );
}
