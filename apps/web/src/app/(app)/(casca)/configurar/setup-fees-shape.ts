// The shape of the fees the setup's step "Assinatura" shows (FI-041, FI-042), apart from the island that draws them:
// the server reads it (fees-data.ts) and the browser draws it (setup-fees.tsx), and a value a "use client" module exports
// is only a reference on the server, never the value.
import type { StateTone } from "../../../../ui/state-line.tsx";

/** The fields the step always asks. */
export const SETUP_FEES = [
  "entry_cents",
  "installments",
  "installment_cents",
  "success_percent",
  "success_min_cents",
] as const;

export interface SetupFeeField {
  key: string;
  kind: "money" | "count" | "percent";
  label: string;
}

export interface SetupFeesData {
  /** The fields in sight: the ones the step asks, and any other the contract's reading filled. */
  fields: SetupFeeField[];
  /** Each field in sight as it opens: what the contract's reading said where it filled it, else the terms in force. */
  shown: Record<string, string>;
  /** Each field in sight as the terms in force say it ("1.500,00", "30"), blank where nothing is in force. */
  inForce: Record<string, string>;
  /** The fields of the terms in force not in sight, kept as they are. */
  kept: Record<string, string>;
  /** The fields filled from the contract's reading. */
  read: string[];
  /** The terms in force for every case, in a line, or null when the firm has none yet. */
  line: string | null;
  /** Where the reading of the contract stands, with what to check and the way to ask again; null with nothing to say. */
  reading: { text: string; tone: StateTone; note: string | null; ask: string | null } | null;
  /** Changes when a reading lands, so the fields open again on what it read. */
  stamp: string;
}

export interface SetupFeesWords {
  title: string;
  lead: string;
  inForce: string;
  none: string;
  readMark: string;
  asking: string;
  errors: Record<string, string>;
  failed: string;
}
