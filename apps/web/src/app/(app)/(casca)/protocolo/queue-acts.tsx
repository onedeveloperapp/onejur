"use client";

// The acts of the filing queue (parity TB-087, TB-089): the firm's ways, for who decides; a lawyer's way in one court's
// system, among those the firm allows and the screen offers; the ready packages the lawyer signs there, chosen and filed
// as one batch by their way; and a batch stopped. What came of each act is said where the person acted.
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { ToggleChip } from "../../../../ui/toggle-chip.tsx";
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
import { Field } from "../../../../ui/field.tsx";
import type { FilingTerm } from "../../../../domains/tribunais/index.ts";
import { automated, FilingRisk, type RiskWords } from "./filing-risk.tsx";

type Way = "browser" | "extension" | "hand";
type System = "projudi" | "eproc" | "pje" | "esaj" | "outro";

export interface QueueWords {
  ways: Record<Way, string>;
  /** What a person reads before turning on a way that files on a court's screen. */
  risk: RiskWords;
  waySave: string;
  waySaved: string;
  way: string;
  approve: string;
  approved: string;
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
  cpfSave: string;
  cpfSaved: string;
  psc: string;
  authorize: string;
  authorizing: string;
  code: string;
  codeSend: string;
  codeSent: string;
  confirmHeld: string;
  confirmedHeld: string;
  notFiled: string;
  notFiledSaid: string;
  linkShow: string;
  linkCode: string;
  linkEnd: string;
  linkEnded: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

// What the latest act came to, kept above the rows too: an act that moves its row away (a batch approved, a package
// filed) refreshes the page, and the row with its own line is gone, so the page says it in its own place.
let lastSaid: string | null = null;
const listeners = new Set<() => void>();
function tell(said: string) {
  lastSaid = said;
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The latest act's outcome, at the top of the queue, where it stays after its row left. */
export function QueueOutcome() {
  const said = useSyncExternalStore(
    subscribe,
    () => lastSaid,
    () => null,
  );
  return said ? (
    <p className="bg-primary-tint text-text-primary m-0 rounded-md px-3 py-2 text-sm" role="status">
      {said}
    </p>
  ) : null;
}

function useAct(words: QueueWords) {
  const router = useRouter();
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
      tell(ok);
      start(() => router.refresh());
    }
  };
  return { busy, said, run };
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
            {words.ways[way]}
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

export function MyWay({
  court,
  system,
  current,
  offered,
  term,
  words,
}: {
  court: string;
  system: System;
  current: Way;
  offered: Way[];
  /** The lawyer's filing term in force, folded beside the risk. */
  term: FilingTerm | null;
  words: QueueWords;
}) {
  const { busy, said, run } = useAct(words);
  const [way, setWay] = useState(current);
  const [aware, setAware] = useState(false);
  // An automated way the lawyer did not have here is chosen with them aware of the risk (parity TB-087).
  const turningOn = automated(way) && way !== current;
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

export function Approve({
  court,
  system,
  packages,
  words,
}: {
  court: string;
  system: System;
  packages: { id: string; label: string }[];
  words: QueueWords;
}) {
  const { busy, said, run } = useAct(words);
  const [chosen, setChosen] = useState<string[]>(packages.map((p) => p.id));
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  return (
    <div className="flex flex-col gap-3">
      <span className="flex flex-wrap gap-2">
        {packages.map((p) => (
          <ToggleChip key={p.id} name={`pacote-${p.id}`} checked={chosen.includes(p.id)} onChange={() => toggle(p.id)}>
            {p.label}
          </ToggleChip>
        ))}
      </span>
      <span>
        <Button
          disabled={busy || chosen.length === 0}
          onClick={() => void run(() => approveAction(court, system, chosen), words.approved)}
        >
          {busy ? words.working : words.approve.replace("{count}", String(chosen.length))}
        </Button>
      </span>
      <Said said={said} />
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
          {busy ? words.working : words.stop}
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
          onClick={() =>
            void run(async () => {
              const r = await giveLoginAction(court, system, login, password);
              if (!r.code) setPassword("");
              return r;
            }, words.loginGiven)
          }
        >
          {busy ? words.working : words.loginGive}
        </Button>
      </div>
      {connection ? (
        <span>
          <Button
            size="sm"
            variant="text"
            disabled={busy}
            onClick={() => void run(() => endLoginAction(connection), words.loginEnded)}
          >
            {words.loginEnd}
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
          <Field
            name="cpf-advogado"
            label={words.cpf}
            inputMode="numeric"
            value={cpf}
            maxLength={14}
            onChange={(e) => setCpf(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={busy || cpf.replace(/\D/gu, "").length !== 11}
            onClick={() => void run(() => declareCpfAction(cpf), words.cpfSaved)}
          >
            {busy ? words.working : words.cpfSave}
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
          {busy ? words.working : words.codeSend}
        </Button>
      </div>
      <Said said={said} />
    </div>
  );
}

/** The lawyer's word on a court's summary OneJur held while it learns the system (TB-092). */
export function ConfirmHeld({ submission, words }: { submission: string; words: QueueWords }) {
  const { busy, said, run } = useAct(words);
  return (
    <span className="flex flex-col gap-1">
      <span>
        <Button
          size="sm"
          disabled={busy}
          onClick={() => void run(() => confirmHeldAction(submission), words.confirmedHeld)}
        >
          {busy ? words.working : words.confirmHeld}
        </Button>
      </span>
      <Said said={said} />
    </span>
  );
}

/** A filing whose answer OneJur could not read, that the lawyer says never got to the court (TB-094). */
export function NotFiled({ submission, words }: { submission: string; words: QueueWords }) {
  const { busy, said, run } = useAct(words);
  return (
    <span className="flex flex-col gap-1">
      <span>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void run(() => notFiledAction(submission), words.notFiledSaid)}
        >
          {busy ? words.working : words.notFiled}
        </Button>
      </span>
      <Said said={said} />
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
            {busy ? words.working : words.linkEnd}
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
          {words.linkCode.replace(
            "{hour}",
            new Date(shown.until).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
          )}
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
          {asking ? words.working : words.linkShow}
        </Button>
      </span>
      <Said said={failed} />
    </div>
  );
}
