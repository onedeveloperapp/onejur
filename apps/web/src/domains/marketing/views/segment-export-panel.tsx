"use client";

// A segment taken to the firm's own marketing tools as a spreadsheet (parity MK-031), for who makes segments, opened by
// the address (?exportar=): it says first that the file holds personal data and how many people, the person picks the
// columns (what a tool asks first comes chosen), and "Baixar planilha" asks the server for the file, which the database
// puts on the record (who, when, which segment, how many people, which columns) before any row is read. A refusal is
// said in its words; one that would answer the same again offers no second try. OneJur never sends a campaign.
import { DownloadSimpleIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "../../../ui/button.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { Notice } from "../../../ui/notice.tsx";
import { ToggleChip } from "../../../ui/toggle-chip.tsx";
import { DEFAULT_COLUMNS, SEGMENT_COLUMNS, type SegmentColumn } from "./segments.ts";

type Said = { kind: "done"; count: number; left: number } | { kind: "refused"; code: string } | null;

/** The refusals that answer the same however many times they are asked. */
const FINAL = new Set(["daily_limit", "too_many", "empty", "segment_not_found", "term_missing", "not_allowed"]);

/** Saves the bytes the server wrote under the name it gave. */
function saveFile(bytes: Blob, name: string) {
  const address = URL.createObjectURL(bytes);
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(address), 1000);
}

export function SegmentExportPanel({
  segment,
  fileUrl,
  closeHref,
  words,
}: {
  segment: { id: string; name: string; count: number | null };
  /** Where the server writes the file (a POST of the segment and the columns). */
  fileUrl: string;
  closeHref: string;
  words: Record<string, string>;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  const [columns, setColumns] = useState<SegmentColumn[]>([...DEFAULT_COLUMNS]);
  const [working, setWorking] = useState(false);
  const [said, setSaid] = useState<Said>(null);

  const toggle = (column: SegmentColumn) =>
    setColumns((was) =>
      was.includes(column)
        ? was.filter((one) => one !== column)
        : SEGMENT_COLUMNS.filter((one) => one === column || was.includes(one)),
    );

  const download = async () => {
    setSaid(null);
    if (columns.length === 0) {
      setSaid({ kind: "refused", code: "none_chosen" });
      return;
    }
    setWorking(true);
    try {
      const response = await fetch(fileUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ segment: segment.id, columns }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { code?: unknown } | null;
        setSaid({ kind: "refused", code: typeof body?.code === "string" ? body.code : "failed" });
        return;
      }
      const name =
        /filename="([^"]+)"/u.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "segmento.xlsx";
      saveFile(await response.blob(), name);
      setSaid({
        kind: "done",
        count: Number(response.headers.get("x-pessoas") ?? 0),
        left: Number(response.headers.get("x-restantes") ?? 0),
      });
      router.refresh();
    } catch {
      setSaid({ kind: "refused", code: "failed" });
    } finally {
      setWorking(false);
    }
  };

  const people =
    segment.count === null
      ? null
      : segment.count === 1
        ? w("seg.people_one")
        : w("seg.people", { count: segment.count.toLocaleString("pt-BR") });
  const refusal =
    said?.kind === "refused"
      ? said.code === "none_chosen"
        ? w("exp.none_chosen")
        : (words[`error.${said.code}`] ?? w("error.failed"))
      : null;
  const final = said?.kind === "refused" && FINAL.has(said.code);

  return (
    <Drawer
      title={w("exp.title", { name: segment.name })}
      closeLabel={w("exp.close")}
      closeIcon={<XIcon size={22} aria-hidden />}
      onClose={() => router.push(closeHref, { scroll: false })}
      footer={
        <div className="flex flex-col gap-2">
          {refusal ? (
            <p role="status" className="text-text-primary flex items-center gap-2 text-sm font-semibold">
              <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
              {refusal}
            </p>
          ) : null}
          {said?.kind === "done" ? (
            <p role="status" className="text-text-primary text-sm font-semibold">
              {said.count === 1 ? w("exp.done_one") : w("exp.done", { count: said.count.toLocaleString("pt-BR") })}{" "}
              {said.left === 0
                ? w("exp.left_none")
                : said.left === 1
                  ? w("exp.left_one")
                  : w("exp.left", { count: said.left })}
            </p>
          ) : null}
          <span className="flex flex-wrap items-center gap-2">
            {final || said?.kind === "done" ? null : (
              <Button disabled={working} onClick={() => void download()}>
                <DownloadSimpleIcon size={18} aria-hidden />
                {working ? w("exp.working") : w("exp.download")}
              </Button>
            )}
            <Button
              variant={final || said?.kind === "done" ? "primary" : "text"}
              disabled={working}
              onClick={() => router.push(closeHref, { scroll: false })}
            >
              {w("exp.close")}
            </Button>
          </span>
        </div>
      }
    >
      {people ? <Notice tone="info">{w("exp.line", { people })}</Notice> : null}
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="text-text-primary mb-1 text-sm font-bold">{w("exp.columns")}</legend>
        <div className="flex flex-wrap gap-2">
          {SEGMENT_COLUMNS.map((column) => (
            <ToggleChip
              key={column}
              name="coluna"
              checked={columns.includes(column)}
              onChange={() => toggle(column)}
              disabled={said?.kind === "done"}
            >
              {w(`col.${column}`)}
            </ToggleChip>
          ))}
        </div>
      </fieldset>
      <p className="text-text-secondary-dark m-0 text-sm">{w("exp.record")}</p>
    </Drawer>
  );
}
