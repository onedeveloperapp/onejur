// What OneJur writes each use from (the rule "a configuration says what is in force for each use, before its list"),
// read the way the work picks it, so the library's tiles and its "Esperam você" say what OneJur will do:
// - the petition of a case, as worker.piece_target picks it: the firm's own default petition of the use (the area's
//   before the general one, the module's before the general one, the kind of lawsuit's before the one for both), else
//   the platform's default of the case's module; a case of one of the firm's own areas has no module, so the platform
//   gives it none, and with no model of the firm's OneJur does not write its petition;
// - the power of attorney, as worker.paper_target and the paper's work pick it: the firm's own default (the module's
//   before the general one), else the platform's general text.
// Pure: the page computes the tiles, a test holds the order.

export type UseSource = "firm" | "platform" | "none";
export type LawsuitKind = "juizado" | "comum";

export interface UseLine {
  /** The kind of lawsuit the line is for, when the petition splits by it; null when one model serves both. */
  kind: LawsuitKind | null;
  source: UseSource;
  /** The model in force; null for none, and for the platform's general text of a paper. */
  model: { id: string; name: string; provisional: boolean } | null;
}

export interface UseInForce {
  key: string;
  document: "peticao" | "procuracao";
  area: { id: string; name: string } | null;
  module: { key: string; name: string } | null;
  lines: UseLine[];
}

export interface FirmModelLike {
  id: string;
  name: string;
  document: string;
  proceeding_kind: string | null;
  area_id: string | null;
  module_key: string | null;
  is_default: boolean;
}

export interface PlatformModelLike {
  id: string;
  name: string;
  document: string;
  proceeding_kind: string | null;
  module_key: string | null;
  is_default: boolean;
  provisional: boolean;
}

const KINDS: readonly LawsuitKind[] = ["juizado", "comum"];

/** false before true, as `order by x is null` sorts. */
const nullLast = (value: unknown) => (value === null || value === undefined ? 1 : 0);

/** The petition of a case of an area (or of a module) and a kind of lawsuit, as worker.piece_target picks it. */
export function petitionInForce(
  firm: readonly FirmModelLike[],
  platform: readonly PlatformModelLike[],
  use: { areaId: string | null; moduleKey: string | null; kind: LawsuitKind },
): Omit<UseLine, "kind"> {
  const own = firm
    .filter(
      (m) =>
        m.document === "peticao" &&
        m.is_default &&
        (m.proceeding_kind === null || m.proceeding_kind === use.kind) &&
        (m.area_id === null || m.area_id === use.areaId) &&
        (m.module_key === null || m.module_key === use.moduleKey),
    )
    .map((m, at) => ({ m, at }))
    .sort(
      (a, b) =>
        nullLast(a.m.area_id) - nullLast(b.m.area_id) ||
        nullLast(a.m.module_key) - nullLast(b.m.module_key) ||
        nullLast(a.m.proceeding_kind) - nullLast(b.m.proceeding_kind) ||
        a.at - b.at,
    )[0]?.m;
  if (own) return { source: "firm", model: { id: own.id, name: own.name, provisional: false } };
  if (use.moduleKey === null) return { source: "none", model: null };
  const general = platform
    .filter(
      (r) =>
        r.document === "peticao" &&
        r.is_default &&
        r.module_key === use.moduleKey &&
        (r.proceeding_kind === null || r.proceeding_kind === use.kind),
    )
    .map((r, at) => ({ r, at }))
    .sort((a, b) => nullLast(a.r.proceeding_kind) - nullLast(b.r.proceeding_kind) || a.at - b.at)[0]?.r;
  return general
    ? { source: "platform", model: { id: general.id, name: general.name, provisional: general.provisional } }
    : { source: "none", model: null };
}

/** One line when both kinds of lawsuit are written from the same model, else one per kind. */
function petitionLines(
  firm: readonly FirmModelLike[],
  platform: readonly PlatformModelLike[],
  areaId: string | null,
  moduleKey: string | null,
): UseLine[] {
  const lines = KINDS.map((kind) => ({ kind, ...petitionInForce(firm, platform, { areaId, moduleKey, kind }) }));
  const [first, second] = lines;
  return first!.source === second!.source && first!.model?.id === second!.model?.id
    ? [{ ...first!, kind: null }]
    : lines;
}

/**
 * The uses OneJur writes in the view the person chose: the petition of each of the firm's own areas (of one area when
 * the view narrows to it; one general petition for a firm with no area), the module's petition once the module is
 * chosen, and the power of attorney.
 */
export function usesInForce(view: {
  firm: readonly FirmModelLike[];
  platform: readonly PlatformModelLike[];
  areas: readonly { id: string; name: string }[];
  module: { key: string; name: string } | null;
  /** The area the view narrows to, when it does. */
  area: string | null;
}): UseInForce[] {
  const uses: UseInForce[] = [];
  if (view.module) {
    uses.push({
      key: `peticao:${view.module.key}`,
      document: "peticao",
      area: null,
      module: view.module,
      lines: petitionLines(view.firm, view.platform, null, view.module.key),
    });
  } else {
    const areas = view.area ? view.areas.filter((a) => a.id === view.area) : view.areas;
    if (areas.length === 0 && !view.area) {
      uses.push({
        key: "peticao",
        document: "peticao",
        area: null,
        module: null,
        lines: petitionLines(view.firm, view.platform, null, null),
      });
    }
    for (const area of areas) {
      uses.push({
        key: `peticao:${area.id}`,
        document: "peticao",
        area,
        module: null,
        lines: petitionLines(view.firm, view.platform, area.id, null),
      });
    }
  }
  const moduleKey = view.module?.key ?? null;
  const power = view.firm
    .filter((m) => m.document === "procuracao" && m.is_default && (m.module_key === null || m.module_key === moduleKey))
    .sort((a, b) => nullLast(a.module_key) - nullLast(b.module_key))[0];
  uses.push({
    key: "procuracao",
    document: "procuracao",
    area: null,
    module: null,
    lines: [
      power
        ? { kind: null, source: "firm", model: { id: power.id, name: power.name, provisional: false } }
        : { kind: null, source: "platform", model: null },
    ],
  });
  return uses;
}

/** The uses OneJur cannot write: a line of "Esperam você" each. */
export function usesWithout(uses: readonly UseInForce[]): UseInForce[] {
  return uses.filter((use) => use.lines.some((line) => line.source === "none"));
}
