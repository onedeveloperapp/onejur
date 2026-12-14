"use client";

// The acts of the filing queue (parity TB-087, TB-089): the firm's ways, for who decides; a lawyer's way in one court's
// system, among those the firm allows and the screen offers; the ready packages the lawyer signs there, chosen and filed
// as one batch by their way; and a batch stopped. What came of each act is said where the person acted.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { ToggleChip } from "../../../../ui/toggle-chip.tsx";
import { approveAction, endLoginAction, firmWaysAction, giveLoginAction, myWayAction, stopAction } from "./actions.ts";
import { Field } from "../../../../ui/field.tsx";

type Way = "browser" | "extension" | "hand";
type System = "projudi" | "eproc" | "pje" | "esaj" | "outro";

export interface QueueWords {
  ways: Record<Way, string>;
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
  working: string;
  failed: string;
  errors: Record<string, string>;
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
    if (!result.code) start(() => router.refresh());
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

export function FirmWays({ chosen, words }: { chosen: Way[]; words: QueueWords }) {
  const { busy, said, run } = useAct(words);
  const [ways, setWays] = useState<Way[]>(chosen);
  const toggle = (way: Way) => setWays((w) => (w.includes(way) ? w.filter((x) => x !== way) : [...w, way]));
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
      <span>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void run(() => firmWaysAction(ways), words.firmSaved)}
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
  words,
}: {
  court: string;
  system: System;
  current: Way;
  offered: Way[];
  words: QueueWords;
}) {
  const { busy, said, run } = useAct(words);
  const [way, setWay] = useState<Way>(current);
  return (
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
        onClick={() => void run(() => myWayAction(court, system, way), words.waySaved)}
      >
        {busy ? words.working : words.waySave}
      </Button>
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

/** The lawyer's court login for OneJur's browser (TB-088): given once and sealed; ended at once. */
export function CourtLogin({
  court,
  system,
  connection,
  words,
}: {
  court: string;
  system: System;
  connection: string | null;
  words: QueueWords;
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
