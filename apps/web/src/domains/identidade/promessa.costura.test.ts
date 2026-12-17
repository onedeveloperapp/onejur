// The check of a promise, in the screen and in the database (@onejur/rules/promessa, private.promise_in): over the
// same cases both find the same words, or none, so the step never lets through a text the database then refuses with
// no field to name, nor refuses one the database would take. Run by npm run test:costura, which gives
// EMBEDDED_DB_URL.
import { PROMISE_CASES } from "@onejur/rules/promessa-casos";
import { promiseIn } from "@onejur/rules/promessa";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.EMBEDDED_DB_URL;

/** The words as the database returns them: in lower case, with no accents. */
const plain = (words: string | null) =>
  words === null ? null : words.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

describe.skipIf(!url)("the check of a promise", () => {
  let admin: Sql;

  beforeAll(() => {
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
  });

  afterAll(async () => {
    await admin.end({ timeout: 5 });
  });

  it("finds the same words as the rule, case by case", async () => {
    for (const [text, words] of PROMISE_CASES) {
      const [row] = await admin<{ found: string | null }[]>`select private.promise_in(${text}) as found`;
      expect(row?.found ?? null, text).toBe(plain(words));
      expect(plain(promiseIn(text)), text).toBe(plain(words));
    }
  });
});
