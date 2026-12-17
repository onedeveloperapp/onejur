// The Segments through the app's own code against the embedded database (parity MK-029 to MK-031): the term accepted
// by the command, the filters counted by the live count's route and saved by the command (each as a jsonb object, the
// way the database reads them), the page's read, and the spreadsheet written by its route with the people the database
// gave, never a minor nor a test case. An invented firm, its partner and its people. Run by npm run test:costura,
// which gives EMBEDDED_DB_URL.
import postgres, { type Sql } from "postgres";
import { unzipSync, strFromU8 } from "fflate";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Claims } from "../../infra/db.ts";

// An action and a route read the session from the request's cookies; here the partner signed in below stands for it.
const session = vi.hoisted(() => ({ claims: null as Claims | null }));
vi.mock("../../infra/session.ts", () => ({
  currentClaims: async () => session.claims,
  authClient: async () => null,
  requestOrigin: async () => "http://localhost",
}));
vi.mock("next/cache", async (original) => ({
  ...(await original<typeof import("next/cache")>()),
  revalidatePath: () => undefined,
}));

const url = process.env.EMBEDDED_DB_URL;

const post = (body: unknown) =>
  new Request("http://localhost/marketing/segmentos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe.skipIf(!url)("the Segments through the app", () => {
  let admin: Sql;
  let firm = "";
  let term = "";
  let segment = "";

  beforeAll(async () => {
    process.env.APP_DATABASE_URL = url;
    process.env.DATABASE_SSL = "off";
    admin = postgres(url ?? "", { max: 1, prepare: false, onnotice: () => {} });
    const [p] = await admin<{ id: string }[]>`select tests.person('segmentos.a') as id`;
    const person = p!.id;
    const [f] = await admin<{ id: string }[]>`select tests.firm('Escritório Segmentos A', ${person}) as id`;
    firm = f!.id;
    const [s] = await admin<{ id: string }[]>`
      insert into auth.sessions (id, user_id, created_at, updated_at, aal)
      values (gen_random_uuid(), ${person}, now(), now(), 'aal2') returning id`;
    session.claims = { sub: person, role: "authenticated", aal: "aal2", session_id: s!.id };

    const [area] = await admin<{ id: string }[]>`
      insert into core.firm_areas (org_id, law_area, name, source) values (${firm}, 'familia', 'Família', 'person')
      returning id`;
    const people = await admin<{ id: string; full_name: string }[]>`
      insert into core.people (org_id, full_name, birth_date, city, uf, email)
      values (${firm}, 'Ana Segmento Teste', '1980-03-10', 'Goiânia', 'GO', 'ana@exemplo.test'),
             (${firm}, 'Bruno Segmento Teste', '1975-01-20', 'Anápolis', 'GO', null),
             (${firm}, 'Carla Segmento Teste', (current_date - interval '9 years')::date, 'Goiânia', 'GO', null),
             (${firm}, 'Davi Segmento Teste', '1990-09-09', 'Goiânia', 'GO', null)
      returning id, full_name`;
    const id = (name: string) => people.find((one) => one.full_name.startsWith(name))!.id;
    const cases = await admin<{ id: string; is_test: boolean }[]>`
      insert into cases.cases (org_id, number, area_id, origin, stage, opened_by, is_test)
      values (${firm}, 1, ${area!.id}, 'hand', 'documents', ${person}, false),
             (${firm}, 2, ${area!.id}, 'hand', 'documents', ${person}, true)
      returning id, is_test`;
    const real = cases.find((one) => !one.is_test)!.id;
    const test = cases.find((one) => one.is_test)!.id;
    await admin`
      insert into cases.parties (case_id, org_id, person_id, role)
      values (${real}, ${firm}, ${id("Ana")}, 'author'), (${real}, ${firm}, ${id("Bruno")}, 'author'),
             (${real}, ${firm}, ${id("Carla")}, 'author'), (${test}, ${firm}, ${id("Davi")}, 'author')`;
    const [t] = await admin<{ id: string }[]>`
      insert into core.consent_terms (key, version, title, body)
      values ('marketing-escritorio',
              (select coalesce(max(version), 0) + 1 from core.consent_terms where key = 'marketing-escritorio'),
              'Termo de marketing', ${"O escritório assume o uso dos dados das pessoas em marketing. ".repeat(2)})
      returning id`;
    term = t!.id;
  });

  afterAll(async () => {
    if (!admin) return;
    await admin.begin(async (tx) => {
      await tx`select set_config('app.erasure', 'on', true)`;
      await tx`delete from core.firms where id = ${firm}`;
    });
    await admin`delete from core.firm_term_acceptances where term_id = ${term}`;
    await admin`delete from core.consent_terms where id = ${term}`;
    await admin.end({ timeout: 5 });
  });

  it("accepts the term, counts the filters live and saves them as the database reads them", async () => {
    const { acceptMarketingTerm, saveSegment } = await import("./commands.ts");
    expect(await acceptMarketingTerm({ term })).toMatchObject({ ok: true });

    const { POST: count } = await import("../../app/(app)/(casca)/marketing/segmentos/contagem/route.ts");
    const all = await count(post({ filters: {} }));
    expect(all.status).toBe(200);
    expect(await all.json()).toEqual({ count: 2 });
    const goiania = await count(post({ filters: { cities: ["goiania"] } }));
    expect(await goiania.json()).toEqual({ count: 1 });
    const wrong = await count(post({ filters: { age_min: 10 } }));
    expect(await wrong.json()).toEqual({ code: "filters_invalid" });

    const saved = await saveSegment({ segment: null, name: "Clientes de Goiás", filters: { ufs: ["GO"] } });
    expect(saved).toMatchObject({ ok: true });
    segment = (saved as { ok: true; data: { id: string } }).data.id;
    const [row] = await admin<{ filters: unknown }[]>`select filters from mkt.segments where id = ${segment}`;
    expect(row!.filters).toEqual({ ufs: ["GO"] });

    const { readSegments } = await import("./queries.ts");
    const page = await readSegments(session.claims!);
    expect(page.page?.numbers).toEqual({ reachable: 2, refused: 0, minors: 1 });
    expect(page.page?.segments?.map((one) => [one.name, one.count])).toEqual([["Clientes de Goiás", 2]]);
  });

  it("writes the spreadsheet with the people the database gave, on the record", async () => {
    const { POST: file } = await import("../../app/(app)/(casca)/marketing/segmentos/planilha/route.ts");
    const refused = await file(post({ segment, columns: ["nome", "senha"] }));
    expect(refused.status).toBe(400);

    const answer = await file(post({ segment, columns: ["nome", "email", "idade"] }));
    expect(answer.status).toBe(200);
    expect(answer.headers.get("x-pessoas")).toBe("2");
    expect(answer.headers.get("content-disposition")).toMatch(/segmento-clientes-de-goias-\d{4}-\d{2}-\d{2}\.xlsx/u);
    const parts = unzipSync(new Uint8Array(await answer.arrayBuffer()));
    // The sheet that says what the file is comes first, so a copy passed on opens on it; the people come second.
    const about = strFromU8(parts["xl/worksheets/sheet1.xml"]!);
    expect(about).toContain("Clientes de Goiás");
    expect(about).toContain("dados pessoais");
    const people = strFromU8(parts["xl/worksheets/sheet2.xml"]!);
    expect(people).toContain("Ana Segmento Teste");
    expect(people).toContain("Bruno Segmento Teste");
    expect(people).toContain("ana@exemplo.test");
    expect(people).not.toContain("Carla Segmento Teste");
    expect(people).not.toContain("Davi Segmento Teste");

    const [record] = await admin<{ metadata: unknown }[]>`
      select metadata from ops.audit_events where org_id = ${firm} and action = 'mkt.segment_exported'`;
    expect(record!.metadata).toEqual({ people: 2, columns: ["nome", "email", "idade"] });
  });
});
