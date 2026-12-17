"use client";

// "Levar a carteira inteira" (parity TR-057, TB-060; docs/PLANO.md F9 and 4.3), a button in plain sight for who decides
// for the firm. It says what goes in the file and that it holds every client's personal data, begins on the record
// (the command answers how many rows each sheet holds), then reads each sheet a page at a time by GET under the
// session, each with its bar, and writes the workbook here, in the browser. Nothing is saved of a portfolio that could
// not be read whole: a page that fails stops it, says which sheet, and "Tentar de novo" goes on from that page with the
// same export, which costs none of the day's times; a refusal that would answer the same again offers no button.
import { CheckCircleIcon, DownloadSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../../ui/button.tsx";
import { Card, CardTitle } from "../../../ui/card.tsx";
import { cn } from "../../../ui/cn.ts";
import { Notice } from "../../../ui/notice.tsx";
import { StateLine } from "../../../ui/state-line.tsx";
import {
  fillIn,
  leftText,
  PORTFOLIO_SHEETS,
  portfolioFileName,
  portfolioLine,
  portfolioPageOf,
  portfolioRefusalOf,
  portfolioWorkbook,
  refusalRetries,
  refusalText,
  rowsText,
  type PortfolioBegun,
  type PortfolioCounts,
  type PortfolioSheet,
  type PortfolioWords,
} from "./portfolio.ts";

type Cell = string | number | null;
type SheetState = "waits" | "reading" | "read" | "failed";

/** Where a reading stands: the export, what each sheet holds, what was read, and where it goes on from. */
interface Reading {
  exportId: string;
  counts: PortfolioCounts;
  left: number;
  lines: Record<PortfolioSheet, Cell[][]>;
  at: number;
  offset: number;
}

type Said =
  | { kind: "refused"; text: string; again: boolean }
  | { kind: "failed"; sheet: PortfolioSheet }
  | { kind: "unwritten" }
  | { kind: "expired" }
  | { kind: "done"; file: string; counts: PortfolioCounts; left: number };

const DAY = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const TIME = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const FILE_DAY = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", dateStyle: "short" });

const empty = (): Record<PortfolioSheet, Cell[][]> =>
  Object.fromEntries(PORTFOLIO_SHEETS.map((sheet) => [sheet, []])) as unknown as Record<PortfolioSheet, Cell[][]>;

/** The bytes saved by the browser as a file, with nothing kept on the way. */
function save(bytes: Uint8Array, name: string, type: string): void {
  const address = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), 10_000);
}

/** A page of a sheet, by GET under the session; the refusal's code when it is not one. */
async function readPage(
  exportId: string,
  sheet: PortfolioSheet,
  offset: number,
): Promise<{ ok: true; rows: Record<string, unknown>[]; more: boolean } | { ok: false; code: string }> {
  const address = `/api/carteira?exportacao=${encodeURIComponent(exportId)}&folha=${sheet}&de=${offset}`;
  try {
    const response = await fetch(address, { cache: "no-store", credentials: "same-origin" });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const code = (body as { code?: unknown } | null)?.code;
      return { ok: false, code: typeof code === "string" ? code : "failed" };
    }
    const page = portfolioPageOf(body);
    return page ? { ok: true, ...page } : { ok: false, code: "failed" };
  } catch {
    return { ok: false, code: "failed" };
  }
}

function SheetLine({
  name,
  state,
  done,
  total,
  words,
}: {
  name: string;
  state: SheetState;
  done: number;
  total: number;
  words: PortfolioWords;
}) {
  const said =
    state === "read"
      ? words.sheetRead
      : state === "failed"
        ? words.sheetFailed
        : state === "reading"
          ? fillIn(words.sheetReading, { done: done.toLocaleString("pt-BR"), total: total.toLocaleString("pt-BR") })
          : words.sheetWaits;
  const share = total > 0 ? Math.min(done / total, 1) : state === "read" ? 1 : 0;
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="text-text-primary text-sm font-semibold">{name}</span>
        <span className="text-text-muted text-sm tabular-nums">{said}</span>
      </div>
      <div
        role="progressbar"
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={Math.max(total, 1)}
        aria-valuenow={state === "read" ? Math.max(total, 1) : done}
        aria-valuetext={said}
        className="bg-grey-50 h-1.5 overflow-hidden rounded-full"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width]",
            state === "failed" ? "bg-error" : state === "read" ? "bg-success" : "bg-primary",
          )}
          style={{ width: `${Math.round((state === "read" ? 1 : share) * 100)}%` }}
        />
      </div>
    </li>
  );
}

export function PortfolioExport({
  firm,
  words,
  begin,
}: {
  firm: string;
  words: PortfolioWords;
  /** The page's server action: the command that begins the portfolio on the record. */
  begin: () => Promise<PortfolioBegun>;
}) {
  const reading = useRef<Reading | null>(null);
  const running = useRef(false);
  const [busy, setBusy] = useState<"beginning" | "reading" | "writing" | null>(null);
  const [states, setStates] = useState<Record<PortfolioSheet, SheetState> | null>(null);
  const [read, setRead] = useState<Record<PortfolioSheet, number> | null>(null);
  const [counts, setCounts] = useState<PortfolioCounts | null>(null);
  const [said, setSaid] = useState<Said | null>(null);

  // A reading under way is lost if the page goes: the browser asks first.
  useEffect(() => {
    if (busy === null) return;
    const hold = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", hold);
    return () => window.removeEventListener("beforeunload", hold);
  }, [busy]);

  const mark = (sheet: PortfolioSheet, state: SheetState, done?: number) => {
    setStates((before) => (before ? { ...before, [sheet]: state } : before));
    if (done !== undefined) setRead((before) => (before ? { ...before, [sheet]: done } : before));
  };

  /** Reads from where the reading stands to the end, then writes the file; stops at the first page that fails. */
  const readOn = async (current: Reading) => {
    setBusy("reading");
    for (; current.at < PORTFOLIO_SHEETS.length; current.at += 1, current.offset = 0) {
      const sheet = PORTFOLIO_SHEETS[current.at]!;
      mark(sheet, "reading", current.lines[sheet].length);
      for (;;) {
        const page = await readPage(current.exportId, sheet, current.offset);
        if (!page.ok) {
          mark(sheet, "failed");
          if (page.code === "portfolio_not_begun") {
            // Past its time, or no longer this person's to read: only a new beginning reads it.
            reading.current = null;
            setSaid({ kind: "expired" });
          } else {
            setSaid({ kind: "failed", sheet });
          }
          return;
        }
        for (const row of page.rows) current.lines[sheet].push(portfolioLine(sheet, row, words));
        current.offset += page.rows.length;
        mark(sheet, "reading", current.lines[sheet].length);
        if (!page.more) break;
      }
      mark(sheet, "read", current.lines[sheet].length);
    }
    setBusy("writing");
    // A breath for the screen to say the file is being written: writing a large one holds the page for a moment.
    await new Promise((resolve) => window.setTimeout(resolve, 30));
    const { writeWorkbook, XLSX_TYPE } = await import("@onejur/documents/xlsx-write");
    const now = new Date();
    const bytes = writeWorkbook(
      portfolioWorkbook({
        firm,
        made: { day: DAY.format(now), time: TIME.format(now) },
        lines: current.lines,
        words,
      }),
    );
    const file = portfolioFileName(firm, FILE_DAY.format(now), words);
    save(bytes, file, XLSX_TYPE);
    const taken = Object.fromEntries(
      PORTFOLIO_SHEETS.map((sheet) => [sheet, current.lines[sheet].length]),
    ) as PortfolioCounts;
    reading.current = null;
    setSaid({ kind: "done", file, counts: taken, left: current.left });
  };

  const run = async (goOn: boolean) => {
    if (running.current) return;
    running.current = true;
    setSaid(null);
    try {
      let current = goOn ? reading.current : null;
      if (!current) {
        setBusy("beginning");
        setStates(null);
        setRead(null);
        const begun = await begin().catch((): PortfolioBegun => ({ ok: false, code: "failed" }));
        if (!begun.ok) {
          const code = portfolioRefusalOf(begun.code);
          setSaid({ kind: "refused", text: refusalText({ ...begun, code }, words), again: refusalRetries(code) });
          return;
        }
        current = { exportId: begun.export, counts: begun.counts, left: begun.left, lines: empty(), at: 0, offset: 0 };
        reading.current = current;
        setCounts(begun.counts);
        setStates(
          Object.fromEntries(PORTFOLIO_SHEETS.map((sheet) => [sheet, "waits"])) as Record<PortfolioSheet, SheetState>,
        );
        setRead(Object.fromEntries(PORTFOLIO_SHEETS.map((sheet) => [sheet, 0])) as Record<PortfolioSheet, number>);
      }
      await readOn(current);
    } catch {
      // Whatever broke on the way (a file too large for this browser to write): nothing was saved, what was read stays
      // and trying again goes on from it.
      setSaid(
        reading.current
          ? { kind: "unwritten" }
          : { kind: "refused", text: refusalText({ code: "failed" }, words), again: true },
      );
    } finally {
      running.current = false;
      setBusy(null);
    }
  };

  const final = said?.kind === "refused" && said.again === false;
  const failedSheet = said?.kind === "failed" ? said.sheet : null;
  // Trying again goes on with the same export, from the page that failed or to the writing that failed.
  const goOn = failedSheet !== null || said?.kind === "unwritten";

  return (
    <Card>
      <CardTitle icon={<DownloadSimpleIcon size={22} aria-hidden />} hint={words.hint}>
        {words.title}
      </CardTitle>
      {said?.kind === "done" ? (
        <div className="flex flex-col gap-3">
          <Notice tone="success" icon={<CheckCircleIcon size={20} />}>
            <span className="break-words">{fillIn(words.done, { file: said.file })}</span>
          </Notice>
          <ul className="flex flex-col gap-1">
            {PORTFOLIO_SHEETS.map((sheet) => (
              <li key={sheet} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-text-primary">{words.sheets[sheet].name}</span>
                <span className="text-text-primary font-semibold tabular-nums">
                  {rowsText(said.counts[sheet], words)}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-text-secondary-dark text-sm">{leftText(said.left, words)}</p>
          <Notice tone="warning" icon={<WarningCircleIcon size={20} />}>
            {words.care}
          </Notice>
        </div>
      ) : (
        <>
          {states && read && counts ? (
            <div className="flex flex-col gap-3">
              <p className="text-text-muted text-xs font-bold tracking-wide uppercase">{words.progressTitle}</p>
              <ul className="flex flex-col gap-3">
                {PORTFOLIO_SHEETS.map((sheet) => (
                  <SheetLine
                    key={sheet}
                    name={words.sheets[sheet].name}
                    state={states[sheet]}
                    done={read[sheet]}
                    total={counts[sheet]}
                    words={words}
                  />
                ))}
              </ul>
            </div>
          ) : (
            // What each sheet holds is a definition, folded until asked for (the review of 2026-12-17,
            // settings-setup-20): the card opens on what it does and its care.
            <details>
              <summary className="text-text-primary cursor-pointer text-sm font-semibold">{words.goesTitle}</summary>
              <ul className="mt-2 flex flex-col gap-2">
                {PORTFOLIO_SHEETS.map((sheet) => (
                  <li key={sheet} className="flex flex-col">
                    <span className="text-text-primary text-sm font-semibold">{words.sheets[sheet].name}</span>
                    <span className="text-text-secondary-dark text-sm">{words.sheets[sheet].goes}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <Notice tone="warning" icon={<WarningCircleIcon size={20} />}>
            {words.care}
          </Notice>
          <p className="text-text-secondary-dark text-sm">{words.record}</p>
          {busy === "beginning" || busy === "reading" ? <StateLine doing={words.reading} /> : null}
          {busy === "writing" ? <StateLine doing={words.writing} /> : null}
          {said?.kind === "refused" ? <Notice tone={said.again ? "error" : "warning"}>{said.text}</Notice> : null}
          {failedSheet ? (
            <Notice tone="error">{fillIn(words.failed, { sheet: words.sheets[failedSheet].name })}</Notice>
          ) : null}
          {said?.kind === "expired" ? <Notice tone="warning">{words.expired}</Notice> : null}
          {said?.kind === "unwritten" ? <Notice tone="error">{words.unwritten}</Notice> : null}
          {final ? null : (
            <Button
              className="self-start"
              variant={goOn ? "outline" : "primary"}
              disabled={busy !== null}
              onClick={() => void run(goOn)}
            >
              <DownloadSimpleIcon size={18} aria-hidden />
              {busy ? words.reading : goOn ? words.again : words.go}
            </Button>
          )}
        </>
      )}
    </Card>
  );
}
