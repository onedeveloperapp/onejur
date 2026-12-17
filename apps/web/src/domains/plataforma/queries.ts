// Every read of the platform's domain (docs/PLANO.md 5.1): the frame of the logged area, the marks that make a screen
// live and what waits on the person, each in the one transaction of read(), with my_viewer.
import { asServer, read, type Claims, type Viewer } from "../../infra/db.ts";

export interface Marks {
  /** The firm's counters by subject, which the live island compares. */
  firm: Record<string, number>;
  /** The platform's revision of its reference data. */
  platform: number;
  /** True when the worker has not beaten for a while: OneJur's own work may take longer. */
  worker_late: boolean;
}

/** A notice of OneJur to every firm (parity OP-027), until the person sets it aside. */
export interface Announcement {
  id: string;
  title: string;
  body: string | null;
  level: "info" | "warning" | "critical";
  link: string | null;
}

export interface Frame {
  firmName: string | null;
  personName: string | null;
  /** The person's photo in the firm, once kept (parity ID-039). */
  personPhoto: string | null;
  /** How many of the bell's notices are new since the person last looked (OP-036). */
  bellNew: number;
  /** The plan the firm has now and where it comes from (parity ID-057). */
  planName: string | null;
  planSource: "founding" | "courtesy" | "subscription" | null;
  /** Whether OneJur sells any plan now: the indicator offers "Ver os planos" only then. */
  plansOnSale: boolean;
  announcements: Announcement[];
  /** Where OneJur's own support answers (parity ID-069): digits with the country's code, and an e-mail. */
  support: { whatsapp?: string; email?: string };
}

/** The marks of the firm, and of one case when it is asked (a UUID; anything else reads none). */
export async function readMarks(
  claims: Claims,
  caseId: string | null = null,
): Promise<{ viewer: Viewer; marks: Marks | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) => [tx<{ marks: Marks }[]>`select live.my_marks(${caseId}) as marks`] as const,
  );
  return { viewer, marks: results[0][0]?.marks ?? null };
}

/** The frame of the logged area: who reads, the names it shows and the marks it renders with, in one transaction. */
export async function readFrame(claims: Claims): Promise<{ viewer: Viewer; frame: Frame; marks: Marks | null }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<
          {
            firm_name: string | null;
            person_name: string | null;
            person_photo: string | null;
            bell_new: number | null;
            plan_name: string | null;
            plan_source: "founding" | "courtesy" | "subscription" | null;
            plans_on_sale: boolean | null;
            announcements: Announcement[] | null;
            support: { whatsapp?: string; email?: string } | null;
          }[]
        >`select * from api.my_frame()`,
        tx<{ marks: Marks }[]>`select live.my_marks() as marks`,
      ] as const,
  );
  const names = results[0][0];
  return {
    viewer,
    frame: {
      firmName: names?.firm_name ?? null,
      personName: names?.person_name ?? null,
      personPhoto: names?.person_photo ?? null,
      bellNew: names?.bell_new ?? 0,
      planName: names?.plan_name ?? null,
      planSource: names?.plan_source ?? null,
      plansOnSale: names?.plans_on_sale ?? false,
      announcements: names?.announcements ?? [],
      support: names?.support ?? {},
    },
    marks: results[1][0]?.marks ?? null,
  };
}

/** One line of what waits for the person, as the database keeps it: the words come from the catalog by message_key. */
export interface AttentionRow {
  id: number;
  kind: string;
  grp: string;
  icon: string;
  message_key: string;
  /** The page that answers the line (a path of the app), when its kind names one. */
  place: string | null;
  subject_type: string;
  subject_id: string;
  case_id: string | null;
  since: Date;
  due_at: Date | null;
  late_at: Date | null;
  detail: Record<string, unknown>;
  /** False for "Para conferir": shown to who decides, never counted (TR-004, TR-012). */
  counts: boolean;
}

/** One notice of the person's bell. */
export interface BellRow {
  id: number;
  kind: string;
  message_key: string;
  params: Record<string, unknown>;
  link: string | null;
  created_at: Date;
  is_new: boolean;
}

/** What waits for the person and the latest notices of their bell, in one transaction (the drawer, the page). */
export async function readWaiting(
  claims: Claims,
  notices = 20,
): Promise<{ viewer: Viewer; attention: AttentionRow[]; bell: BellRow[] }> {
  const { viewer, results } = await read(
    claims,
    (tx) =>
      [
        tx<AttentionRow[]>`select * from api.my_attention()`,
        tx<BellRow[]>`select * from api.my_bell(${notices})`,
      ] as const,
  );
  return { viewer, attention: [...results[0]], bell: [...results[1]] };
}

/** The worker's last beat, for the Vercel's watch: one statement as the server; a database that does not answer throws. */
export async function readWorkerBeat(): Promise<{ workerAt: string | null }> {
  const [row] = await asServer((tx) => tx<{ v: { worker_at: string | null } }[]>`select api.watch_beat() as v`);
  return { workerAt: row?.v.worker_at ?? null };
}
