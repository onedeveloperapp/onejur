// The course of a lawsuit read at its court by the number alone (parity TB-061): TJGO's Projudi or the aggregator
// (infra/course.ts) for a firm on the real vendors, in production and, outside it, for one whose simulators the
// operator keeps off (the user, 2026-12-16); the test court's stand-in for a test firm on its simulators, and nothing
// for another firm on them. Each movement kept once, the next reading kept for its day, a failure tried again a week
// later.
import type { TransactionSql } from "postgres";
import { courseFailure, courseSource } from "../../../infra/course.ts";
import { onStandIns } from "../../../infra/stand-in.ts";
import type { Handler } from "../../../infra/worker/types.ts";

interface CourseTarget {
  org_id: string;
  cnj: string;
  court: string;
  test_firm: boolean;
  stand_ins: boolean;
  aggregator: string;
}

export const courseHandler: Handler = async ({ job, sql, log }) => {
  const id = job.key;
  const [row] = await sql<{ t: CourseTarget | null }[]>`select worker.course_target(${id}::uuid) as t`;
  const t = row?.t;
  if (!t) return;
  let source: string | null = null;
  let read: unknown = null;
  let failure: string | null = null;
  if (onStandIns(t.stand_ins)) {
    if (t.test_firm) {
      source = "teste";
      const [stand] = await sql<{ r: unknown }[]>`select worker.course_stand_in(${t.cnj}) as r`;
      read = stand?.r ?? { found: false };
    } else {
      failure = "no_source";
    }
  } else {
    const found = courseSource(t.cnj, t.aggregator);
    if (!found) {
      failure = "no_source";
    } else {
      source = found.name;
      try {
        read = await found.read(t.cnj);
      } catch (thrown) {
        failure = courseFailure(thrown);
      }
    }
  }
  return async (tx: TransactionSql) => {
    const [saved] = await tx<{ n: number }[]>`
      select worker.course_saved(${id}::uuid, ${source}, ${read ? tx.json(read as never) : null}::jsonb, ${failure}) as n`;
    log("course_read", { lawsuit: id, source, new: saved?.n ?? 0, failure });
  };
};
