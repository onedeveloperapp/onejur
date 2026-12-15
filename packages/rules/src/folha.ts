/**
 * The month's payroll (`folha-v1`; parity TR-065, TR-066; ONE's lib/team/payroll.ts, carried as it was): the payroll is
 * organized, never calculated (OneJur computes no tax). The accountant's report, read by OneJur (task
 * `equipe.folha.leitura`), gives each person's name, CPF, gross, charges, benefits and net, nothing more; a value it could
 * not read is none, never zero. A month closes only when every line is the Time's or set aside and every value is
 * there, and the day of pay a closing proposes is the fifth working day of the month after (CLT, art. 459, § 1º):
 * Monday to Saturday count, Sundays and the national holidays of federal law do not. The bills of a closed month are
 * written by the books: the net of each person on the day of pay, the charges with what the payroll withheld on the
 * 20th of the month after, the benefits on the day of pay. Pure.
 */
import { isValidCpf, onlyDigits } from "@onejur/fields";
import { nationalHoliday } from "./deadlines.ts";

export const PAYROLL_RULE = "folha-v1";
export const PAYROLL_TASK = "equipe.folha.leitura";

export const PAYROLL_VALUES = ["gross", "charges", "benefits", "net"] as const;
export type PayrollValue = (typeof PAYROLL_VALUES)[number];

/** The largest value a line takes, in cents (one million reais), as the database's check says. */
export const PAYROLL_CENTS_MOST = 100_000_000;

/** The most lines a report gives a month, as the database's check says. */
export const PAYROLL_LINES_MOST = 300;

/** The day of the month after a payroll's on which its charges and withholdings fall due. */
export const PAYROLL_GUIDES_DAY = 20;

/** "2026-11-01" for a month given as "2026-11" or any day of it; null when it is no month. */
export function monthOf(value: string | null | undefined): string | null {
  const match = /^(\d{4})-(\d{2})/u.exec(value ?? "");
  if (!match) return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? `${match[1]}-${match[2]}-01` : null;
}

/** The month before a day's month, as its first day. */
export function previousMonth(today: string): string {
  const [year, month] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  return month === 1 ? `${year - 1}-12-01` : `${year}-${String(month - 1).padStart(2, "0")}-01`;
}

/** The month after a month, as its first day. */
export function nextMonth(month: string): string {
  const [year, number] = [Number(month.slice(0, 4)), Number(month.slice(5, 7))];
  return number === 12 ? `${year + 1}-01-01` : `${year}-${String(number + 1).padStart(2, "0")}-01`;
}

/** The last months up to a day's month, newest first, for the month's selector. */
export function recentMonths(today: string, count = 12): string[] {
  const months: string[] = [];
  let month = `${today.slice(0, 7)}-01`;
  for (let index = 0; index < count; index += 1) {
    months.push(month);
    month = previousMonth(month);
  }
  return months;
}

/** A month as a person reads it: "11/2026". */
export const monthLabel = (month: string): string => `${month.slice(5, 7)}/${month.slice(0, 4)}`;

/** A month as an address carries it: "2026-11". */
export const monthParam = (month: string): string => month.slice(0, 7);

/**
 * The day of pay a closing proposes: the fifth working day of the month after the payroll's, counting Monday to
 * Saturday and skipping Sundays and the national holidays (the rule of the deadlines, `nationalHoliday`). The person
 * changes it where the firm pays on another day or a holiday of its city falls in between. December's payroll had been
 * proposed for 6 January in the old platform, counting the 1st.
 */
export function fifthWorkingDay(month: string): string {
  const [year, number] = [Number(month.slice(0, 4)), Number(month.slice(5, 7))];
  const day = new Date(Date.UTC(number === 12 ? year + 1 : year, number === 12 ? 0 : number, 1, 12));
  let counted = 0;
  for (;;) {
    const iso = day.toISOString().slice(0, 10);
    if (day.getUTCDay() !== 0 && nationalHoliday(iso) === null) counted += 1;
    if (counted === 5) return iso;
    day.setUTCDate(day.getUTCDate() + 1);
  }
}

/** The day the charges and the withholdings of a month's payroll fall due: the 20th of the month after. */
export const guidesDay = (month: string): string =>
  `${nextMonth(month).slice(0, 8)}${String(PAYROLL_GUIDES_DAY).padStart(2, "0")}`;

/** The days a closing may take as the day of pay: from the month's first day to two months after it. */
export function payDayFits(month: string, payOn: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(payOn)) return false;
  const last = nextMonth(nextMonth(month));
  return payOn >= month && payOn <= last;
}

export interface PayrollLineRead {
  name: string;
  /** Eleven digits whose check digits hold, or null. */
  cpf: string | null;
  cents: Record<PayrollValue, number | null>;
}

export interface PayrollRead {
  /** It is a report of a month's payroll, by the model's word. */
  isPayroll: boolean;
  /** The month the report says, "2026-11-01", or null. */
  month: string | null;
  lines: PayrollLineRead[];
  /** What the person should check, in a sentence with no dash and no exclamation mark. */
  note: string;
}

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
const text = (value: unknown, most: number): string =>
  typeof value === "string" ? value.replace(/\s+/gu, " ").trim().slice(0, most) : "";
const plain = (value: string): string => value.replace(/\s*[–—]\s*/gu, ", ").replace(/!/gu, ".");

function valueOf(item: Raw, key: string): number | null {
  const raw = item[key];
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  const cents = Math.round(raw);
  return cents >= 0 && cents <= PAYROLL_CENTS_MOST ? cents : null;
}

/** What OneJur read of the accountant's report, as the month takes it: a value it could not read is none, never zero. */
export function payrollReadingOf(raw: unknown): PayrollRead {
  const answer = record(raw);
  const people = Array.isArray(answer.pessoas) ? answer.pessoas : [];
  return {
    isPayroll: answer.e_relatorio_de_folha === true,
    month: monthOf(text(answer.competencia, 10) || null),
    lines: people.slice(0, PAYROLL_LINES_MOST).flatMap((item) => {
      const person = record(item);
      const name = plain(text(person.nome, 120));
      // eslint-disable-next-line no-control-regex
      if (name.length < 2 || /[\u0000-\u001f]/u.test(name)) return [];
      const cpf = onlyDigits(text(person.cpf, 20));
      return [
        {
          name,
          cpf: cpf.length === 11 && isValidCpf(cpf) ? cpf : null,
          cents: {
            gross: valueOf(person, "bruto_centavos"),
            charges: valueOf(person, "encargos_centavos"),
            benefits: valueOf(person, "beneficios_centavos"),
            net: valueOf(person, "liquido_centavos"),
          },
        },
      ];
    }),
    note: plain(text(answer.observacoes, 300)),
  };
}

/** A line of a month as its standing reads it. */
export interface PayrollLineState {
  /** The person of the Time it is of, or null while the report's name is asked. */
  personId: string | null;
  setAside: boolean;
  cents: Record<PayrollValue, number | null>;
}

/** Where a month stands: what is owed before it closes, and whether it may. */
export interface PayrollStanding {
  /** Lines whose name the Time does not have yet, asked in their own line. */
  unmatched: number;
  /** Lines with a value nobody read nor typed. */
  missingValues: number;
  /** Lines kept in the payroll (not set aside). */
  kept: number;
  /** Every line is the Time's or set aside, every value is there, and one line at least is kept. */
  closable: boolean;
}

export function payrollStanding(lines: readonly PayrollLineState[]): PayrollStanding {
  const live = lines.filter((line) => !line.setAside);
  const unmatched = live.filter((line) => line.personId === null).length;
  const missingValues = live.filter((line) => PAYROLL_VALUES.some((value) => line.cents[value] === null)).length;
  return { unmatched, missingValues, kept: live.length, closable: live.length > 0 && !unmatched && !missingValues };
}

/** The sums of a month's lines kept in the payroll, value by value. */
export function payrollTotals(lines: readonly PayrollLineState[]): Record<PayrollValue, number> {
  const totals: Record<PayrollValue, number> = { gross: 0, charges: 0, benefits: 0, net: 0 };
  for (const line of lines) {
    if (line.setAside) continue;
    for (const value of PAYROLL_VALUES) totals[value] += line.cents[value] ?? 0;
  }
  return totals;
}
