"use client";

// Why a lead was lost (parity MK-004; the canvas "Funil, antes e depois", 2026-12-04: a card dropped on "Perdido" asks
// the reason): a question in front of the person, one of the platform's reasons or of the firm's own, and nothing is
// lost until they choose. The same dialog serves the board and the card's panel, both mounted on one page, and a closed
// dialog stays in it: each copy names its field by an id of its own, or the label of the one in front names the hidden
// one (found by the walk of 2026-12-16).
import { useId, useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Dialog } from "../../../ui/dialog.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { SelectField } from "../../../ui/select-field.tsx";

type Settled = { code: string | null };

export type LoseAct = (card: string, reason: string | null, reasonId: string | null) => Promise<Settled>;

const PLATFORM = "p:";
const FIRM = "f:";

export function LoseDialog({
  card,
  name,
  reasons,
  firmReasons,
  again = false,
  lose,
  onDone,
  words,
}: {
  /** The card asked about; null keeps the dialog closed. */
  card: string | null;
  name: string;
  reasons: readonly string[];
  firmReasons: readonly { id: string; name: string }[];
  /** A card already lost: the same question changes its reason. */
  again?: boolean;
  lose: LoseAct;
  /** Whether the card was lost: false when the person did not go on. */
  onDone: (lost: boolean) => void;
  words: Record<string, string>;
}) {
  const field = `motivo-${useId()}`;
  const [choice, setChoice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const w = (key: string) => words[key] ?? "";

  const finish = (lost: boolean) => {
    setChoice("");
    setError(null);
    onDone(lost);
  };

  const submit = () => {
    if (!card) return;
    if (!choice) {
      setError(w("lose.choose"));
      return;
    }
    start(async () => {
      const reason = choice.startsWith(PLATFORM) ? choice.slice(PLATFORM.length) : null;
      const reasonId = choice.startsWith(FIRM) ? choice.slice(FIRM.length) : null;
      const result = await lose(card, reason, reasonId).catch(() => ({ code: "failed" }));
      if (result.code) {
        setError(words[`error.${result.code}`] ?? w("error.failed"));
        return;
      }
      finish(true);
    });
  };

  return (
    <Dialog
      open={card !== null}
      onClose={() => (pending ? undefined : finish(false))}
      title={fillTemplate(w("lose.title"), { name })}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={() => finish(false)} disabled={pending}>
            {w("lose.cancel")}
          </Button>
          <Button size="sm" onClick={submit} disabled={pending}>
            {again ? w("lose.submit_again") : w("lose.submit")}
          </Button>
        </>
      }
    >
      <p className="text-text-secondary-dark text-sm">{w("lose.line")}</p>
      <SelectField
        name="motivo"
        id={field}
        label={w("lose.reason")}
        placeholder={w("lose.choose")}
        value={choice}
        onChange={(event) => {
          setChoice(event.target.value);
          setError(null);
        }}
        options={[
          ...reasons.map((reason) => ({ value: `${PLATFORM}${reason}`, label: reason })),
          ...firmReasons.map((reason) => ({ value: `${FIRM}${reason.id}`, label: reason.name })),
        ]}
        error={error}
      />
    </Dialog>
  );
}
