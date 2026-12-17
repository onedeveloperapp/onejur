"use client";

// The acts of the filing queue (parity TB-087, TB-089): the firm's ways, for who decides; a lawyer's way in one court's
// system, among those the firm allows and the screen offers, chosen or changed in a dialog; the ready packages the
// lawyer signs there, chosen and sent to the court as one batch after a dialog that names them; and a batch stopped.
// What came of each act is said where the person acted, and, on the queue's page, above the cards too, with its hour:
// an act that moves its row away (a batch approved, a package back to ready) takes the row and its own line with it.
// An act that cannot be undone (a batch sent to the court, a filing confirmed on the court's summary, a package said
// never to have reached the court) is confirmed in front of the person first, in the kit's dialog.
import { isValidCpf } from "@onejur/fields";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { ConfirmButton, type ActsWords, type MenuAct } from "../../../../ui/acts-menu.tsx";
import { Button } from "../../../../ui/button.tsx";
import { Dialog } from "../../../../ui/dialog.tsx";
import { DocumentField } from "../../../../ui/document-field.tsx";
import { Field } from "../../../../ui/field.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { clock } from "../../../../ui/time.ts";
import { ToggleChip } from "../../../../ui/toggle-chip.tsx";
import { useKitWords } from "../../../../ui/unsaved.tsx";
import {
  approveAction,
  authorizeAction,
  batchCodeAction,
  confirmHeldAction,
  declareCpfAction,
  endLoginAction,
  firmWaysAction,
  giveLoginAction,
  linkEndAction,
  linkStartAction,
  myWayAction,
  notFiledAction,
  stopAction,
} from "./actions.ts";
import type { FilingTerm } from "../../../../domains/tribunais/index.ts";
import { automated, FilingRisk, type RiskWords } from "./filing-risk.tsx";

type Way = "browser" | "extension" | "hand";
type System = "projudi" | "eproc" | "pje" | "esaj" | "outro";

export interface QueueWords {
  ways: Record<Way, string>;
  /** What a person reads before turning on a way that files on a court's screen. */
  risk: RiskWords;
  /** The ways in a chip, short enough for a phone: "Navegador do OneJur", "Extensão", "À mão (sempre)". */
  waysShort: Record<Way, string>;
  waySave: string;
  waySaved: string;
  way: string;
  /** "Trocar a forma", once the lawyer chose one. */
  wayChange: string;
  /** The way's dialog: its question, its line and its primary. */
  wayKeep: string;
  approve: string;
  approved: string;
  /** The batch's dialog: its question, the cases with what follows ({cases}), and the outcome's title and lines. */
  approveAsk: string;
  approveLine: string;
  approvedTitle: string;
  approvedLine: string;
  approvedLearning: string;
  firmSave: string;
  firmSaved: string;
  stop: string;
  stopped: string;
  loginUser: string;
  loginPassword: string;
  loginGive: string;
  loginGiven: string;
  loginEnd: string;
  loginEnded: string;
  cpf: string;
  cpfInvalid: string;
  cpfSave: string;
  cpfSaved: string;
  psc: string;
  authorize: string;
  authorizing: string;
  code: string;
  codeSend: string;
  codeSent: string;
  confirmHeld: string;
  confirmHeldAsk: string;
  confirmHeldLine: string;
  confirmedHeld: string;
  notFiled: string;
  notFiledAsk: string;
  notFiledLine: string;
  notFiledConfirm: string;
  notFiledSaid: string;
  linkShow: string;
  linkCode: string;
  linkEnd: string;
  linkEnded: string;
  /** "às {hour}", after the outcome said above the cards. */
  saidAt: string;
  back: string;
  confirm: string;
  /** The word of a button while it saves; each other act says its own (busy). */
  working: string;
  busy: {
    approve: string;
    stop: string;
    code: string;
    confirm: string;
    mark: string;
    linkShow: string;
    linkEnd: string;
    loginGive: string;
    loginEnd: string;
    cpf: string;
  };
  failed: string;
  errors: Record<string, string>;
}

/** An act's outcome the page keeps above its cards, and, for a batch approved, the dialog that says what comes next. */
interface QueueSaid {
  said: string;
  at: number;
  dialog?: { title: string; line: string };
}

const Outcome = createContext<((said: QueueSaid) => void) | null>(null);

/**
 * The queue page's own place for what the latest act came to: kept while the person is on the page, gone when they
 * come back to it, said with its hour. Where no page keeps it (a case's card, the settings), the act says it in its row
 * or in its dialog.
 */
export function QueueOutcomeProvider({ words, children }: { words: QueueWords; children: ReactNode }) {
  const [said, setSaid] = useState<QueueSaid | null>(null);
  const [dialog, setDialog] = useState<QueueSaid["dialog"] | null>(null);
  const kit = useKitWords();
  const tell = (next: QueueSaid) => {
    setSaid(next);
    setDialog(next.dialog ?? null);
  };
  return (
    <Outcome.Provider value={tell}>
      {said ? (
        <p className="bg-primary-tint text-text-primary m-0 rounded-md px-3 py-2 text-sm" role="status">
          {said.said} <span className="text-text-secondary-dark">{words.saidAt.replace("{hour}", clock(said.at))}</span>
        </p>
      ) : null}
      {children}
      <Dialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog?.title ?? ""}
        unsaved={false}
        footer={
          <Button variant="primary" onClick={() => setDialog(null)} autoFocus>
            {kit?.understood ?? words.back}
          </Button>
        }
      >
        {dialog?.line ? <p className="text-text-secondary-dark text-sm">{dialog.line}</p> : null}
      </Dialog>
    </Outcome.Provider>
  );
}

function useAct(words: QueueWords) {
  const router = useRouter();
  const tell = useContext(Outcome);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const run = async (act: () => Promise<{ code: string | null }>, ok: string) => {
    setBusy(true);
    setSaid(null);
    const result = await act().catch(() => ({ code: "failed" }));
    setBusy(false);
    setSaid(result.code ? (words.errors[result.code] ?? words.failed) : ok);
    if (!result.code) {
      tell?.({ said: ok, at: Date.now() });
      start(() => router.refresh());
    }
  };
  return { busy, said, run };
}

/**
 * An act confirmed in the kit's dialog: on success the page keeps its outcome (with what comes next, when given) and
 * is read again; with no page to keep it, the dialog says it before it closes.
 */
function useConfirmed() {
  const router = useRouter();
  const tell = useContext(Outcome);
  const [, start] = useTransition();
  return (
    act: (value?: string) => Promise<{ code: string | null }>,
    ok: string,
    next?: { title: string; line: string },
  ): Pick<MenuAct, "run" | "outcome"> => ({
    run: async (value) => {
      const result = await act(value).catch(() => ({ code: "failed" }));
      if (!result.code) {
        tell?.({ said: ok, at: Date.now(), dialog: next });
        start(() => router.refresh());
      }
      return result;
    },
    outcome: tell ? undefined : (next ?? { title: ok }),
  });
}

function actsWords(words: QueueWords, working: string): ActsWords {
  return {
    back: words.back,
    confirm: words.confirm,
    save: words.wayKeep,
    working,
    failed: words.failed,
    errors: words.errors,
  };
}

function Said({ said }: { said: string | null }) {
  return said ? (
    <p className="text-text-primary m-0 text-sm" role="status">
      {said}
    </p>
  ) : null;
}

export function FirmWays({ chosen, term, words }: { chosen: Way[]; term: FilingTerm | null; words: QueueWords }) {
  const { busy, said, run } = useAct(words);
  const [ways, setWays] = useState<Way[]>(chosen);
  const [aware, setAware] = useState(false);
  const toggle = (way: Way) => setWays((w) => (w.includes(way) ? w.filter((x) => x !== way) : [...w, way]));
  // A way the firm did not allow before is turned on with who decides aware of the risk (parity TB-087).
  const turningOn = ways.some((way) => automated(way) && !chosen.includes(way));
  return (
    <div className="flex flex-col gap-3">
      <span className="flex flex-wrap gap-2">
        {(["browser", "extension", "hand"] as const).map((way) => (
          <ToggleChip
            key={way}
            name={`forma-${way}`}
            checked={way === "hand" || ways.includes(way)}
            disabled={way === "hand"}
            onChange={() => toggle(way)}
          >
            {words.waysShort[way]}
          </ToggleChip>
        ))}
      </span>
      {turningOn ? (
        <FilingRisk
          parts={["firm"]}
          name="ciencia-escritorio"
          terms={term ? [term] : []}
          aware={aware}
          onAware={setAware}
          words={words.risk}
        />
      ) : null}
      <span>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void run(() => firmWaysAction(ways, turningOn && aware), words.firmSaved)}
        >
          {busy ? words.working : words.firmSave}
        </Button>
      </span>
      <Said said={said} />
    </div>
  );
}

/**
 * The lawyer's way in one system: a field with its button, and the court's risk to read when the way chosen files on a
 * court's screen (TB-087). Once the lawyer chose (`chosen`), the field waits behind "Trocar a forma".
 */
export function MyWay({
  court,
  system,
  current,
  offered,
  term,
  words,
  chosen,
}: {
  court: string;
  system: System;
  current: Way;
  offered: Way[];
  /** The lawyer's filing term in force, folded beside the risk. */
  term: FilingTerm | null;
  words: QueueWords;
  chosen?: boolean;
}) {
  const { busy, said, run } = useAct(words);
  const [way, setWay] = useState<Way>(current);
  const [aware, setAware] = useState(false);
  // An automated way the lawyer did not have here is chosen with them aware of the risk (parity TB-087).
  const turningOn = automated(way) && way !== current;
  // Once chosen, the choice waits behind "Trocar a forma", so the card shows the way in force and not a form.
  const [shown, setShown] = useState(chosen !== true);
  if (!shown) {
    return (
      <span>
        <Button size="sm" variant="outline" onClick={() => setShown(true)}>
          {words.wayChange}
        </Button>
      </span>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          name={`forma-${court}-${system}`}
          label={words.way}
          value={way}
          options={offered.map((w) => ({ value: w, label: words.ways[w] }))}
          onChange={(e) => setWay(e.target.value as Way)}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void run(() => myWayAction(court, system, way, turningOn && aware), words.waySaved)}
        >
          {busy ? words.working : words.waySave}
        </Button>
      </div>
      {turningOn ? (
        <FilingRisk
          parts={["lawyer"]}
          name={`ciencia-${court}-${system}`}
          terms={term ? [term] : []}
          aware={aware}
          onAware={setAware}
          words={words.risk}
        />
      ) : null}
      <Said said={said} />
    </div>
  );
}

/**
 * The ready packages the lawyer signs in a system, chosen and sent to the court as one batch by their way, after a
 * dialog that names each case; the outcome says what comes next, and, where OneJur still learns the system's screens,
 * that the first filing stops at the court's summary for the lawyer's word.
 */
export function Approve({
  court,
  system,
  packages,
  words,
  learning = false,
}: {
  court: string;
  system: System;
  packages: { id: string; label: string }[];
  words: QueueWords;
  learning?: boolean;
}) {
  const confirmed = useConfirmed();
  const [chosen, setChosen] = useState<string[]>(packages.map((p) => p.id));
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const label = words.approve.replace("{count}", String(chosen.length));
  const cases = packages
    .filter((p) => chosen.includes(p.id))
    .map((p) => p.label)
    .join("; ");
  return (
    <div className="flex flex-col gap-3">
      {packages.length > 1 ? (
        <span className="flex flex-wrap gap-2">
          {packages.map((p) => (
            <ToggleChip
              key={p.id}
              name={`pacote-${p.id}`}
              checked={chosen.includes(p.id)}
              onChange={() => toggle(p.id)}
            >
              {p.label}
            </ToggleChip>
          ))}
        </span>
      ) : null}
      <span>
        {chosen.length === 0 ? (
          <Button disabled>{label}</Button>
        ) : (
          <ConfirmButton
            variant="primary"
            words={actsWords(words, words.busy.approve)}
            act={{
              key: `lote-${court}-${system}`,
              label,
              title: words.approveAsk,
              line: words.approveLine.replace("{cases}", cases),
              confirm: label,
              ...confirmed(() => approveAction(court, system, chosen), words.approved, {
                title: words.approvedTitle,
                line: learning ? words.approvedLearning : words.approvedLine,
              }),
            }}
          />
        )}
      </span>
    </div>
  );
}

export function StopBatch({ batch, words }: { batch: string; words: QueueWords }) {
  const { busy, said, run } = useAct(words);
  return (
    <span className="flex flex-col gap-1">
      <span>
        <Button
          size="sm"
          variant="text"
          disabled={busy}
          onClick={() => void run(() => stopAction(batch), words.stopped)}
        >
          {busy ? words.busy.stop : words.stop}
        </Button>
      </span>
      <Said said={said} />
    </span>
  );
}

/**
 * The lawyer's court login for OneJur's browser (TB-088): given once and sealed; ended at once. Outlined where it acts
 * inside a form whose own button goes on (a setup's step).
 */
export function CourtLogin({
  court,
  system,
  connection,
  words,
  outlined = false,
}: {
  court: string;
  system: System;
  connection: string | null;
  words: QueueWords;
  outlined?: boolean;
}) {
  const { busy, said, run } = useAct(words);
  const [acting, setActing] = useState<"give" | "end" | null>(null);
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field
          name={`login-${court}-${system}`}
          label={words.loginUser}
          autoComplete="off"
          value={login}
          maxLength={120}
          onChange={(e) => setLogin(e.target.value)}
        />
        <Field
          name={`senha-${court}-${system}`}
          label={words.loginPassword}
          type="password"
          autoComplete="new-password"
          value={password}
          maxLength={200}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button
          size="sm"
          variant={outlined ? "outline" : undefined}
          disabled={busy || login.trim().length < 3 || password.length < 4}
          onClick={() => {
            setActing("give");
            void run(async () => {
              const r = await giveLoginAction(court, system, login, password);
              if (!r.code) setPassword("");
              return r;
            }, words.loginGiven);
          }}
        >
          {busy && acting === "give" ? words.busy.loginGive : words.loginGive}
        </Button>
      </div>
      {connection ? (
        <span>
          <Button
            size="sm"
            variant="text"
            disabled={busy}
            onClick={() => {
              setActing("end");
              void run(() => endLoginAction(connection), words.loginEnded);
            }}
          >
            {busy && acting === "end" ? words.busy.loginEnd : words.loginEnd}
          </Button>
        </span>
      ) : null}
      <Said said={said} />
    </div>
  );
}

/** The lawyer's cloud signature (TB-074): the CPF declared once, then OneJur authorized at their PSC. */
export function CloudSignature({
  hasCpf,
  pscs,
  words,
}: {
  hasCpf: boolean;
  pscs: { slug: string; name: string }[];
  words: QueueWords;
}) {
  const { busy, said, run } = useAct(words);
  const [cpf, setCpf] = useState("");
  const [psc, setPsc] = useState(pscs[0]?.slug ?? "");
  const [going, setGoing] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (!hasCpf) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-end gap-3">
          <DocumentField
            name="cpf-advogado"
            label={words.cpf}
            value={cpf}
            onChange={setCpf}
            invalidMessage={words.cpfInvalid}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={busy || cpf.length !== 11 || !isValidCpf(cpf)}
            onClick={() => void run(() => declareCpfAction(cpf), words.cpfSaved)}
          >
            {busy ? words.busy.cpf : words.cpfSave}
          </Button>
        </div>
        <Said said={said} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          name="psc"
          label={words.psc}
          value={psc}
          options={pscs.map((p) => ({ value: p.slug, label: p.name }))}
          onChange={(e) => setPsc(e.target.value)}
        />
        <Button
          size="sm"
          disabled={going || !psc}
          onClick={async () => {
            setGoing(true);
            setFailed(null);
            const r = await authorizeAction(psc).catch(() => ({ code: "failed" as string | null, url: undefined }));
            if (r.code || !r.url) {
              setGoing(false);
              return setFailed(words.errors[r.code ?? "failed"] ?? words.failed);
            }
            window.location.assign(r.url);
          }}
        >
          {going ? words.authorizing : words.authorize}
        </Button>
      </div>
      {failed ? (
        <p className="text-text-primary m-0 text-sm" role="status">
          {failed}
        </p>
      ) : null}
    </div>
  );
}

/** The court's code the lawyer types for their batch (TB-097): sealed for OneJur's browser, which waits for it. */
export function BatchCode({ batch, words }: { batch: string; words: QueueWords }) {
  const { busy, said, run } = useAct(words);
  const [code, setCode] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <Field
          name={`codigo-${batch}`}
          label={words.code}
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          maxLength={12}
          onChange={(e) => setCode(e.target.value)}
        />
        <Button
          disabled={busy || code.trim().length < 4}
          onClick={() => void run(() => batchCodeAction(batch, code), words.codeSent)}
        >
          {busy ? words.busy.code : words.codeSend}
        </Button>
      </div>
      <Said said={said} />
    </div>
  );
}

/**
 * The lawyer's word on a court's summary OneJur held while it learns the system (TB-092): it sends the filing, so the
 * dialog asks it first.
 */
export function ConfirmHeld({ submission, words }: { submission: string; words: QueueWords }) {
  const confirmed = useConfirmed();
  return (
    <span>
      <ConfirmButton
        variant="primary"
        words={actsWords(words, words.busy.confirm)}
        act={{
          key: `confirmar-${submission}`,
          label: words.confirmHeld,
          title: words.confirmHeldAsk,
          line: words.confirmHeldLine,
          confirm: words.confirmHeld,
          ...confirmed(() => confirmHeldAction(submission), words.confirmedHeld),
        }}
      />
    </span>
  );
}

/**
 * A filing whose answer OneJur could not read, that the lawyer says never got to the court (TB-094): the package goes
 * back to ready, and a second sending is the risk, so the dialog asks the lawyer to say they looked at the court first.
 */
export function NotFiled({ submission, words }: { submission: string; words: QueueWords }) {
  const confirmed = useConfirmed();
  return (
    <span>
      <ConfirmButton
        words={actsWords(words, words.busy.mark)}
        act={{
          key: `nao-chegou-${submission}`,
          label: words.notFiled,
          title: words.notFiledAsk,
          line: words.notFiledLine,
          confirm: words.notFiledConfirm,
          ...confirmed(() => notFiledAction(submission), words.notFiledSaid),
        }}
      />
    </span>
  );
}

/** The code that links the lawyer's extension (TB-098): shown once, for ten minutes; or the link ended. */
export function ExtensionLink({ link, words }: { link: string | null; words: QueueWords }) {
  const { busy, said, run } = useAct(words);
  const [shown, setShown] = useState<{ code: string; until: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (link) {
    return (
      <span className="flex flex-col gap-1">
        <span>
          <Button
            size="sm"
            variant="text"
            disabled={busy}
            onClick={() => void run(() => linkEndAction(link), words.linkEnded)}
          >
            {busy ? words.busy.linkEnd : words.linkEnd}
          </Button>
        </span>
        <Said said={said} />
      </span>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {shown ? (
        <p className="text-text-primary m-0 text-sm">
          {words.linkCode.replace("{hour}", clock(shown.until))}
          <strong className="ml-2 font-mono text-2xl tracking-widest">{shown.code}</strong>
        </p>
      ) : null}
      <span>
        <Button
          size="sm"
          variant="outline"
          disabled={asking}
          onClick={() =>
            void (async () => {
              setAsking(true);
              setFailed(null);
              const r = await linkStartAction().catch(() => ({ code: "failed" }) as { code: string });
              setAsking(false);
              if (r.code || !("linkCode" in r) || !r.linkCode || !r.until) {
                return setFailed(words.errors[r.code ?? "failed"] ?? words.failed);
              }
              setShown({ code: r.linkCode, until: r.until });
            })()
          }
        >
          {asking ? words.busy.linkShow : words.linkShow}
        </Button>
      </span>
      <Said said={failed} />
    </div>
  );
}
