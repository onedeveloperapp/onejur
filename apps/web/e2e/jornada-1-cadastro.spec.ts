// Journey 1, from the sign-up by invitation to the firm's setup (docs/PLANO.md 4.8; parity ID-002, ID-018, ID-027 to
// ID-030; D5, sign-up by the operator's invitation): an invented operator invites a firm in the console; its partner
// opens the link, creates the account and enrols the second factor; founds the firm, whose name comes from the
// invitation; and answers the core setup: herself (WhatsApp, the OAB, who signs), the office (the letterhead sent as a
// PDF, copied by the worker on the server and read into the record), how the firm works, the team, how it files, the
// profile and the scripts written by OneJur and approved, the signing account and the firm's WhatsApp left for later;
// the home then says OneJur waits for the first case. The development AI is the stand-in, which reads nothing of a
// letterhead: its reading is answered here, as the model's.
// Every person and firm is invented.
import crypto from "node:crypto";
import type { Page } from "@playwright/test";
import type { Sql } from "postgres";
import { checkScreen, fitsWidth, trackers } from "./apoio/leitura.ts";
import { answerFactor, signIn, until, type Pessoa } from "./apoio/inventados.ts";
import { expect, press, test } from "./apoio/teste.ts";

const OFFICE = {
  postal_code: "74115060",
  street: "Avenida Exemplo",
  address_number: "120",
  complement: "sala 305",
  district: "Setor Oeste",
  city: "Goiânia",
  uf: "GO",
  phone: "62999990001",
  society_uf: "GO",
  society_number: "2099",
  cnpj: "11222333000181",
};

/** The letterhead of an invented firm, printed as a PDF: a header with the name and a footer with the address. */
async function letterhead(page: Page, firmName: string): Promise<Buffer> {
  await page.setContent(`<html><head><style>
      @page { size: A4; margin: 0 }
      body { margin: 0; font-family: sans-serif; color: #1d3557 }
      header { padding: 36px 56px 12px; border-bottom: 3px solid #1d3557 }
      header h1 { margin: 0; font-size: 26px } header p { margin: 4px 0 0; font-size: 12px }
      footer { position: fixed; bottom: 0; left: 0; right: 0; padding: 12px 56px 28px; border-top: 1px solid #1d3557;
        font-size: 11px }
    </style></head><body>
      <header><h1>${firmName}</h1><p>Sociedade de advogados · OAB/GO 2099 · CNPJ 11.222.333/0001-81</p></header>
      <footer>Avenida Exemplo, 120, sala 305, Setor Oeste, Goiânia GO, 74115-060 · (62) 99999-0001</footer>
    </body></html>`);
  return page.pdf({ format: "A4", printBackground: true });
}

/** The stand-in AI reads nothing: the reading of the letterhead is answered as the model would, once it waits. */
async function answerLetterheadRead(sql: Sql, firm: string, email: string): Promise<boolean> {
  const end = Date.now() + 150_000;
  while (Date.now() < end) {
    const [read] = await sql<{ id: string; status: string }[]>`
      select x.id, x.status from ai.document_reads x
      where x.org_id = ${firm} and (x.status = 'waiting' or x.result -> 'office' = '{}'::jsonb)
      limit 1`;
    if (read) {
      if (read.status !== "waiting") {
        await sql`update ai.document_reads set status = 'waiting', result = null, finished_at = null where id = ${read.id}`;
      }
      const result = { matches: true, legible: true, office: { ...OFFICE, email } };
      const [done] = await sql<{ ok: boolean }[]>`
        select worker.document_read_done(${read.id}, null, true, null, ${sql.json(result)}) as ok`;
      if (done?.ok) return true;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

const stepTitle = (page: Page, text: string) =>
  expect(page.locator("main h2").filter({ hasText: text }).first()).toBeVisible({ timeout: 60_000 });

test("jornada 1: do cadastro por convite ao passo a passo do escritório", async ({ inventados, abrir }) => {
  const { sql, tag } = inventados;
  const firmName = `Prado Exemplo Advogados ${tag}`;

  // The operator invites the firm (the console is exempt from the copy rules).
  const operator = await inventados.operator();
  const console_ = await abrir("computador");
  const o = await console_.newPage();
  await signIn(o, operator, "/admin/convites");
  await o.getByLabel("E-mail de quem vai fundar").fill(inventados.email("socia"));
  await o.getByLabel("Nome do escritório").fill(firmName);
  await press(o.getByRole("button", { name: "Convidar" }));
  const box = o.locator("code").filter({ hasText: "/convite/" });
  await expect(box).toBeVisible();
  const link = (await box.innerText()).trim();
  await checkScreen(o, "o console, os convites", { copy: false });

  // The partner opens the link, creates the account and enrols the second factor.
  const context = await abrir();
  const s = await context.newPage();
  await s.goto(new URL(link).pathname);
  await expect(s.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await trackers(s), "no tracker on the invitation").toEqual([]);
  await checkScreen(s, "o convite");
  const partner: Pessoa = {
    id: "",
    email: inventados.email("socia"),
    password: `Jo-${crypto.randomBytes(12).toString("base64url")}`,
    name: "Helena Exemplo",
    secret: null,
  };
  await s.getByLabel("Seu nome").fill(partner.name);
  await s.getByLabel("Crie uma senha").fill(partner.password);
  await press(s.getByRole("button", { name: "Criar a conta" }));
  await s.waitForURL((url) => url.pathname === "/fator", { timeout: 30_000 });
  await answerFactor(s, partner);

  // She founds the firm, its name from the invitation.
  await s.waitForURL((url) => url.pathname === "/comecar", { timeout: 30_000 });
  await expect(s.getByLabel("Nome do escritório")).toHaveValue(firmName);
  await checkScreen(s, "começar");
  await s.getByLabel("A sua função").selectOption("socio");
  await press(s.getByRole("button", { name: "Fundar o escritório" }));
  await s.waitForURL((url) => /^\/(inicio|configurar)/u.test(url.pathname), { timeout: 30_000 });
  const [member] = await sql<{ org_id: string; role: string; firm_function: string }[]>`
    select m.org_id, m.role, m.firm_function from core.memberships m join auth.users u on u.id = m.user_id
    where u.email = ${partner.email}`;
  expect(member, "she founded the firm, as its owner and a partner").toMatchObject({
    role: "owner",
    firm_function: "socio",
  });
  const firm = member!.org_id;
  await inventados.adopt(firm);

  // The setup opens past the factor, at Você.
  await s.goto("/configurar");
  await stepTitle(s, "Seu WhatsApp");
  const step = s.locator("form:visible").first();
  await checkScreen(s, "o passo Você");
  await step.getByLabel("Seu WhatsApp").fill(
    `(62) 9${String(crypto.randomInt(10_000_000))
      .padStart(8, "0")
      .replace(/^(\d{4})/u, "$1-")}`,
  );
  await step.getByLabel("Estado", { exact: true }).selectOption("GO");
  await step.getByLabel("Número", { exact: true }).fill(String(900_000 + crypto.randomInt(99_999)));
  await step.getByText("Eu assino o que o OneJur prepara").click();
  await press(s.getByRole("button", { name: "Continuar", exact: true }));

  // O escritório: the letterhead sent, copied by the worker and read into the record.
  await stepTitle(s, "O escritório");
  await checkScreen(s, "o passo O escritório");
  const paper = await letterhead(await context.newPage(), firmName);
  const group = s.getByRole("group", { name: "Papel timbrado", exact: true });
  await group
    .locator('input[type="file"]')
    .setInputFiles({ name: "timbrado.pdf", mimeType: "application/pdf", buffer: paper });
  const reading = answerLetterheadRead(sql, firm, inventados.email("contato"));
  const copy = await until(
    () =>
      sql<{ state: string }[]>`select state from core.firm_letterheads where org_id = ${firm}`.then(
        (r) => r[0]?.state ?? null,
      ),
    (state) => state === "ready" || state === "failed",
    150,
  );
  expect(await reading, "the letterhead's reading answered").toBe(true);
  expect(copy, "the letterhead copied by the worker").toBe("ready");
  const read = await until(
    () => sql<{ cnpj: string | null }[]>`select cnpj from core.firm_profile where org_id = ${firm}`.then((r) => r[0]),
    (row) => Boolean(row?.cnpj),
    90,
  );
  expect(read?.cnpj, "read into the firm's record").toBe(OFFICE.cnpj);
  const use = s.getByRole("button", { name: "Usar o timbrado e continuar" });
  await expect(use).toBeVisible({ timeout: 60_000 });
  await expect(s.locator("main input[value='Avenida Exemplo']").first()).toBeAttached({ timeout: 30_000 });
  await press(use);

  // Como trabalha.
  await stepTitle(s, "Como o escritório trabalha");
  await checkScreen(s, "o passo Como trabalha");
  await expect(step.locator('input[name="states"][value="GO"]')).toBeChecked();
  await step.getByText("Cível", { exact: true }).click();
  await step.getByText("Consumidor", { exact: true }).click();
  await step.getByLabel("Das", { exact: true }).fill("08:00");
  await step.getByLabel("Até", { exact: true }).fill("18:00");
  await step.getByText("Por indicação").click();
  await step.getByText("Até 20").click();
  await step.getByLabel("Que sistema o escritório usava antes do OneJur?").selectOption("nenhum");
  await step.getByText("Não", { exact: true }).click();
  await press(s.getByRole("button", { name: "Continuar", exact: true }));

  // Equipe: she works alone for now.
  await stepTitle(s, "sozinho ou com equipe");
  await checkScreen(s, "o passo Equipe");
  await step.getByText("Trabalho sozinho").click();
  const controladoria = step.locator('input[name="controladoria"][value="nao"]');
  if (await controladoria.count()) await controladoria.check();
  await press(s.getByRole("button", { name: "Continuar", exact: true }));

  // Protocolo: the ways the firm allows, as they come.
  await stepTitle(s, "Como o escritório protocola");
  await checkScreen(s, "o passo Protocolo");
  await press(s.getByRole("button", { name: "Continuar", exact: true }));

  // Perfil: written by OneJur, its facts editable in place, approved by her as they came.
  await stepTitle(s, "Como o escritório fala com os clientes");
  await expect(step.getByText("Mude nos campos o que não estiver certo", { exact: false })).toBeVisible({
    timeout: 180_000,
  });
  await checkScreen(s, "o passo Perfil");
  await press(s.getByRole("button", { name: "Aprovar e continuar" }));

  // Roteiros: written by OneJur, put in use by her as they came.
  await stepTitle(s, "Como o escritório atende cada área");
  const publish = s.getByRole("button", { name: /^Usar (o roteiro|os \d+ roteiros) e continuar$/u });
  await expect(publish).toBeVisible({ timeout: 240_000 });
  await checkScreen(s, "o passo Roteiros");
  await press(publish);

  // Assinatura: no account typed, the power of attorney waits in each case until one is connected.
  await stepTitle(s, "Como o cliente assina");
  await checkScreen(s, "o passo Assinatura");
  await press(s.getByRole("button", { name: "Continuar", exact: true }));

  // Canais: the firm's WhatsApp, linked later by who manages it; her own WhatsApp ends the setup.
  await stepTitle(s, "O WhatsApp do escritório");
  await checkScreen(s, "o passo Canais");
  await press(s.getByRole("button", { name: "Concluir", exact: true }));
  await s.waitForURL((url) => url.pathname === "/inicio", { timeout: 60_000 });

  const [done] = await sql<
    { answered: boolean; profile: number; scripts: number; areas: number; signers: number; operation: boolean }[]
  >`
    select f.setup_answered_at is not null as answered,
      (select count(*)::int from core.firm_personalities where org_id = f.id and status = 'approved') as profile,
      (select count(*)::int from core.area_scripts where org_id = f.id and status = 'published') as scripts,
      (select count(*)::int from core.firm_areas where org_id = f.id and removed_at is null) as areas,
      (select count(*)::int from core.firm_signers where org_id = f.id) as signers,
      coalesce((select answered_at is not null from core.firm_operation where org_id = f.id), false) as operation
    from core.firms f where f.id = ${firm}`;
  expect(done, "the core setup answered: the profile, the scripts, the areas, who signs, the operation").toMatchObject({
    answered: true,
    profile: 1,
    operation: true,
  });
  expect(done!.scripts).toBeGreaterThanOrEqual(1);
  expect(done!.areas).toBeGreaterThanOrEqual(2);
  expect(done!.signers).toBeGreaterThanOrEqual(1);

  // The home says OneJur waits for the first case: OneJur's work, never a task of the firm.
  await expect(s.locator("main").getByText("O OneJur espera o primeiro caso").first()).toBeVisible({ timeout: 30_000 });
  expect(await trackers(s), "no tracker in the logged area").toEqual([]);
  expect(await fitsWidth(s), "the home fits its screen").toBe(true);
  await checkScreen(s, "o início depois do passo a passo");
});
