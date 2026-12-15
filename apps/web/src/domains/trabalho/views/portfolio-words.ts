// The words of "Levar a carteira inteira" (parity TR-057, TB-060), said on the server from the trabalho domain's
// catalog and given to the island whole: the product's name in place, the values ({count}, {sheet}, {file}) left for
// the island to fill, so no catalog travels to the browser.
import {
  PORTFOLIO_COLUMN_KEYS,
  PORTFOLIO_SHEETS,
  PORTFOLIO_VALUE_FIELDS,
  type PortfolioSheet,
  type PortfolioValueField,
  type PortfolioWords,
} from "./portfolio.ts";
import { keysStarting, template } from "./words.ts";

/** A text by its key; the key itself would show a missing line, which the catalog's test keeps from happening. */
const line = (key: string): string => template(key) ?? key;

const REFUSAL_CODES = [
  "failed",
  "not_allowed",
  "factor_due",
  "factor_missing",
  "in_visit",
  "no_session",
  "empty",
  "daily_limit_one",
  "daily_limit_many",
  "too_many",
] as const;

export function portfolioWords(): PortfolioWords {
  // Each value a column says in words is the catalog's portfolio.value.<field>.<value>, whichever values it holds.
  const values = Object.fromEntries(
    PORTFOLIO_VALUE_FIELDS.map((field) => {
      const prefix = `portfolio.value.${field}.`;
      const known = keysStarting(prefix).map((key) => key.slice(prefix.length));
      return [field, Object.fromEntries(known.map((value) => [value, line(`portfolio.value.${field}.${value}`)]))];
    }),
  ) as Record<PortfolioValueField, Record<string, string>>;
  return {
    title: line("portfolio.title"),
    hint: line("portfolio.hint"),
    goesTitle: line("portfolio.goes_title"),
    care: line("portfolio.care"),
    record: line("portfolio.record"),
    go: line("portfolio.go"),
    reading: line("portfolio.reading"),
    writing: line("portfolio.writing"),
    progressTitle: line("portfolio.progress_title"),
    sheetWaits: line("portfolio.sheet_waits"),
    sheetReading: line("portfolio.sheet_reading"),
    sheetRead: line("portfolio.sheet_read"),
    sheetFailed: line("portfolio.sheet_failed"),
    failed: line("portfolio.failed"),
    unwritten: line("portfolio.unwritten"),
    again: line("portfolio.again"),
    expired: line("portfolio.expired"),
    done: line("portfolio.done"),
    leftNone: line("portfolio.left_none"),
    leftOne: line("portfolio.left_one"),
    leftMany: line("portfolio.left_many"),
    rowsOne: line("portfolio.rows_one"),
    rowsMany: line("portfolio.rows_many"),
    file: line("portfolio.file"),
    refusals: Object.fromEntries(REFUSAL_CODES.map((code) => [code, line(`portfolio.error.${code}`)])),
    sheets: Object.fromEntries(
      PORTFOLIO_SHEETS.map((sheet) => [
        sheet,
        { name: line(`portfolio.sheet.${sheet}`), goes: line(`portfolio.goes.${sheet}`) },
      ]),
    ) as Record<PortfolioSheet, { name: string; goes: string }>,
    about: {
      sheet: line("portfolio.sheet.about"),
      title: line("portfolio.about.title"),
      made: line("portfolio.about.made"),
      madeAt: line("portfolio.about.made_at"),
      care: line("portfolio.about.care"),
      careLine: line("portfolio.about.care_line"),
      files: line("portfolio.about.files"),
      filesLine: line("portfolio.about.files_line"),
      times: line("portfolio.about.times"),
      timesLine: line("portfolio.about.times_line"),
    },
    columns: Object.fromEntries(PORTFOLIO_COLUMN_KEYS.map((key) => [key, line(`portfolio.col.${key}`)])),
    values,
    yes: line("portfolio.yes"),
    zone: line("portfolio.zone"),
    brasilia: line("portfolio.zone_brasilia"),
  };
}
