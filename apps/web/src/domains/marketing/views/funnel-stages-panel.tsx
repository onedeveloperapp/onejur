"use client";

// An area's stages (parity MK-002; the canvas "Funil, antes e depois", 2026-12-04), for who decides for the firm,
// opened by the address (?etapas=1): the stages in their order, OneJur's own among them (they change place and never
// leave), the firm's with their name and the line of when a card enters each, which OneJur reads the conversation
// with; the two fixed columns said once; the firm's reasons a card is lost beside the platform's. A stage taken out
// with open cards asks where they go before anything is saved. Nothing typed is lost: closing with a change unsaved
// asks first, and the main button saves and closes.
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Chip } from "../../../ui/chip.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { IconButton } from "../../../ui/icon-button.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { FUNNEL_LIMITS } from "./funnel.ts";
import type { FunnelStage } from "./types.ts";

export interface StagesSave {
  area: string;
  stages: { id: string | null; name: string; rule: string | null }[];
  moves: Record<string, string>;
  reasons: string[] | null;
}

export type StagesSaved = { code: string | null; saved: boolean; stage: string | null; cards: number };

type Row = { key: string; id: string | null; one: FunnelStage["key"]; name: string; rule: string };

const clean = (text: string) => text.replace(/\s+/gu, " ").trim();

/** What is wrong with a stage of the firm's, by the same limits as the database, or null. */
export function stageProblem(row: Pick<Row, "one" | "name" | "rule">): "name" | "rule" | null {
  if (row.one) return null;
  const name = clean(row.name);
  if (name.length < FUNNEL_LIMITS.stageName.min || name.length > FUNNEL_LIMITS.stageName.max) return "name";
  const rule = clean(row.rule);
  if (rule.length < FUNNEL_LIMITS.stageRule.min || rule.length > FUNNEL_LIMITS.stageRule.max) return "rule";
  return null;
}

export function FunnelStagesPanel({
  area,
  stages,
  open,
  reasons,
  firmReasons,
  closeHref,
  save,
  words,
}: {
  area: { id: string; name: string; proposed: boolean };
  stages: readonly FunnelStage[];
  /** How many open cards each stage holds. */
  open: Readonly<Record<string, number>>;
  /** The platform's reasons a card is lost. */
  reasons: readonly string[];
  firmReasons: readonly { id: string; name: string }[];
  closeHref: string;
  save: (input: StagesSave) => Promise<StagesSaved>;
  words: Record<string, string>;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  const first = stages.map((stage) => ({
    key: stage.id,
    id: stage.id,
    one: stage.key,
    name: stage.name,
    rule: stage.rule ?? "",
  }));
  const firstReasons = firmReasons.map((reason) => reason.name);
  const [rows, setRows] = useState<Row[]>(first);
  const [mine, setMine] = useState<string[]>(firstReasons);
  const [reason, setReason] = useState("");
  const [moves, setMoves] = useState<Record<string, string>>({});
  const [ask, setAsk] = useState<{ stage: string; cards: number } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [made, setMade] = useState(0);
  const [pending, start] = useTransition();

  const shape = (list: readonly Row[]) => list.map((row) => [row.id, clean(row.name), clean(row.rule)]);
  const dirty =
    JSON.stringify(shape(rows)) !== JSON.stringify(shape(first)) ||
    JSON.stringify(mine) !== JSON.stringify(firstReasons) ||
    clean(reason) !== "";

  const close = () => {
    if (dirty && !leaving) {
      setLeaving(true);
      return;
    }
    router.push(closeHref, { scroll: false });
  };

  const change = (key: string, patch: Partial<Row>) =>
    setRows((list) => list.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const shift = (index: number, by: -1 | 1) =>
    setRows((list) => {
      const next = [...list];
      const [row] = next.splice(index, 1);
      if (row) next.splice(index + by, 0, row);
      return next;
    });

  const addReason = (): string[] | null => {
    const text = clean(reason);
    if (!text) return mine;
    if (text.length < FUNNEL_LIMITS.reason.min || mine.length >= FUNNEL_LIMITS.reasons) {
      setSaid(w("error.reasons_invalid"));
      return null;
    }
    const next = mine.some((name) => name.toLowerCase() === text.toLowerCase()) ? mine : [...mine, text];
    setMine(next);
    setReason("");
    return next;
  };

  const names = rows.map((row) => clean(row.name).toLowerCase());
  const twice = (row: Row) => names.filter((name) => name === clean(row.name).toLowerCase()).length > 1;

  const submit = () => {
    setTried(true);
    setSaid(null);
    // A reason typed and not added yet goes with the save, never dropped.
    const reasonsNow = addReason();
    if (!reasonsNow) return;
    if (rows.some((row) => stageProblem(row) !== null || twice(row))) {
      setSaid(w("error.stages_invalid"));
      return;
    }
    start(async () => {
      const result = await save({
        area: area.id,
        stages: rows.map((row) => ({ id: row.id, name: clean(row.name), rule: row.one ? null : clean(row.rule) })),
        moves,
        reasons: reasonsNow,
      }).catch(() => ({ code: "failed", saved: false, stage: null, cards: 0 }));
      if (result.code) {
        setSaid(words[`error.${result.code}`] ?? w("error.failed"));
        return;
      }
      if (!result.saved && result.stage) {
        setAsk({ stage: result.stage, cards: result.cards });
        return;
      }
      setLeaving(true);
      router.push(closeHref, { scroll: false });
      router.refresh();
    });
  };

  const kept = rows.filter((row): row is Row & { id: string } => row.id !== null);
  const askedName = ask ? (stages.find((stage) => stage.id === ask.stage)?.name ?? "") : "";

  return (
    <Drawer
      // Its own question before closing on what changed: the kit's is off here until the panel takes it.
      unsaved={false}
      title={w("stages.title", { area: area.name })}
      closeLabel={w("panel.close")}
      closeIcon={<XIcon size={22} aria-hidden />}
      onClose={close}
      wide
      footer={
        leaving && dirty ? (
          <div className="flex flex-col gap-3" role="alert">
            <p className="text-text-primary text-sm font-semibold">{w("stages.unsaved")}</p>
            <span className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setLeaving(false)}>
                {w("stages.stay")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => router.push(closeHref, { scroll: false })}>
                {w("stages.leave")}
              </Button>
            </span>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {said ? (
              <p role="status" className="text-text-primary flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
                {said}
              </p>
            ) : null}
            <span className="flex flex-wrap gap-2">
              <Button disabled={pending} onClick={submit}>
                {w("stages.save")}
              </Button>
              <Button variant="text" disabled={pending} onClick={close}>
                {w("stages.cancel")}
              </Button>
            </span>
          </div>
        )
      }
    >
      {area.proposed ? <p className="text-text-secondary-dark text-sm">{w("stages.proposed")}</p> : null}

      {ask ? (
        <section className="border-warning bg-warning-tint flex flex-col gap-3 rounded-xl border p-4">
          <p className="text-text-primary text-sm font-semibold">
            {ask.cards === 1
              ? w("stages.move_ask_one", { stage: askedName })
              : w("stages.move_ask", { stage: askedName, count: ask.cards })}
          </p>
          <SelectField
            name="destino"
            label={w("stages.move_to")}
            placeholder={w("lose.choose")}
            value={moves[ask.stage] ?? ""}
            onChange={(event) => setMoves((was) => ({ ...was, [ask.stage]: event.target.value }))}
            options={kept.map((row) => ({ value: row.id, label: clean(row.name) }))}
          />
        </section>
      ) : null}

      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {rows.map((row, index) => {
          const problem = tried ? stageProblem(row) : null;
          const label = clean(row.name) || w("stages.new");
          return (
            <li key={row.key} className="border-grey-100 flex flex-col gap-3 rounded-xl border p-4">
              <div className="flex flex-wrap items-start gap-2">
                {row.one ? (
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-text-primary font-semibold">{row.name}</span>
                      <Chip tone="primary">{w("stages.one_tag")}</Chip>
                    </span>
                    <span className="text-text-secondary-dark text-sm">{w(`stages.one_rule.${row.one}`)}</span>
                  </div>
                ) : (
                  <Field
                    className="min-w-0 flex-1"
                    name={`etapa-${row.key}`}
                    label={w("stages.name")}
                    value={row.name}
                    maxLength={FUNNEL_LIMITS.stageName.max}
                    error={
                      problem === "name"
                        ? w("error.stage_name_invalid")
                        : tried && twice(row)
                          ? w("error.stage_name_twice")
                          : null
                    }
                    onChange={(event) => change(row.key, { name: event.target.value })}
                  />
                )}
                <span className="flex gap-1">
                  <IconButton
                    label={w("stages.up", { name: label })}
                    disabled={index === 0}
                    onClick={() => shift(index, -1)}
                  >
                    <ArrowUpIcon size={18} aria-hidden />
                  </IconButton>
                  <IconButton
                    label={w("stages.down", { name: label })}
                    disabled={index === rows.length - 1}
                    onClick={() => shift(index, 1)}
                  >
                    <ArrowDownIcon size={18} aria-hidden />
                  </IconButton>
                  {row.one ? null : (
                    <IconButton
                      label={w("stages.remove", { name: label })}
                      onClick={() => setRows((list) => list.filter((item) => item.key !== row.key))}
                    >
                      <TrashIcon size={18} aria-hidden />
                    </IconButton>
                  )}
                </span>
              </div>
              {row.one ? null : (
                <TextAreaField
                  name={`regra-${row.key}`}
                  label={w("stages.rule")}
                  hint={w("stages.rule_hint")}
                  placeholder={w("stages.rule_placeholder")}
                  rows={2}
                  maxLength={FUNNEL_LIMITS.stageRule.max}
                  value={row.rule}
                  error={problem === "rule" ? w("error.stage_rule_invalid") : null}
                  onChange={(event) => change(row.key, { rule: event.target.value })}
                />
              )}
              {row.id && (open[row.id] ?? 0) > 0 ? (
                <span className="text-text-muted text-xs">
                  {open[row.id] === 1
                    ? w("stages.open_cards_one")
                    : w("stages.open_cards", { count: open[row.id] ?? 0 })}
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
      {rows.length < FUNNEL_LIMITS.stages ? (
        <span>
          <Button
            variant="text"
            size="sm"
            onClick={() => {
              setMade((count) => count + 1);
              setRows((list) => [...list, { key: `nova-${made}`, id: null, one: null, name: "", rule: "" }]);
            }}
          >
            <PlusIcon size={16} aria-hidden />
            {w("stages.add")}
          </Button>
        </span>
      ) : null}

      <section className="border-grey-100 flex flex-col gap-1 border-t pt-4">
        <h3 className="text-text-primary text-sm font-bold">{w("stages.fixed")}</h3>
        <p className="text-text-secondary-dark text-sm">{w("stages.won")}</p>
        <p className="text-text-secondary-dark text-sm">{w("stages.lost")}</p>
      </section>

      <section className="border-grey-100 flex flex-col gap-3 border-t pt-4">
        <h3 className="text-text-primary text-sm font-bold">{w("stages.reasons")}</h3>
        <p className="text-text-secondary-dark text-sm">
          {w("stages.platform_reasons", { names: reasons.join(" · ") })}
        </p>
        {mine.length > 0 ? (
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {mine.map((name) => (
              <li
                key={name}
                className="bg-grey-50 inline-flex items-center gap-1 rounded-full py-0.5 pr-0.5 pl-3 text-sm"
              >
                {name}
                <button
                  type="button"
                  aria-label={w("stages.reason_remove", { name })}
                  className="text-text-muted hover:bg-grey-100 inline-flex size-8 items-center justify-center rounded-full"
                  onClick={() => setMine((list) => list.filter((item) => item !== name))}
                >
                  <XIcon size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {mine.length < FUNNEL_LIMITS.reasons ? (
          <div className="flex flex-wrap items-end gap-2">
            <Field
              className="min-w-0 flex-1"
              name="motivo-novo"
              label={w("stages.reason_new")}
              value={reason}
              maxLength={FUNNEL_LIMITS.reason.max}
              onChange={(event) => setReason(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addReason();
                }
              }}
            />
            <Button variant="outline" size="sm" className="mb-0.5" onClick={() => addReason()}>
              {w("stages.reason_add")}
            </Button>
          </div>
        ) : null}
      </section>
    </Drawer>
  );
}
