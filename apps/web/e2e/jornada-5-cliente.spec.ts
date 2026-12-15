// Journey 5, the client's page on a phone (docs/PLANO.md 4.8; parity CA-063 to CA-067): a partner opens a case by
// hand and makes the client's link on the case's card; the client opens it on a phone with no session, in the firm's
// brand and never OneJur's name, with no tracker and no referrer; sends the photo of the identity and the PDF of a
// bill; the worker on the server measures and checks both; a messenger's preview robot gets nothing of the case; the
// firm ends the link, and the page says so with nothing of the case. Every person and document is invented.
import type { Page } from "@playwright/test";
import { checkScreen, fitsWidth, TRACKER, trackers } from "./apoio/leitura.ts";
import { signIn, until } from "./apoio/inventados.ts";
import { expect, press, test } from "./apoio/teste.ts";

/** The invented documents: an identity card drawn as a photo and a bill printed as a PDF. */
async function documents(page: Page): Promise<{ photo: Buffer; bill: Buffer }> {
  await page.setViewportSize({ width: 900, height: 560 });
  await page.setContent(`<body style="margin:0;font-family:sans-serif;background:#e8eef6">
    <div style="margin:30px;padding:28px;border-radius:18px;background:#fff;border:2px solid #4a6fa5;height:440px">
    <h2 style="margin:0 0 18px">REPÚBLICA FEDERATIVA DO BRASIL · CARTEIRA DE IDENTIDADE</h2>
    <p>Nome: MARIA DA SILVA EXEMPLO</p><p>CPF: 529.982.247-25</p><p>Nascimento: 14/03/1985</p>
    <p>Documento de exemplo, pessoa inventada.</p></div></body>`);
  const photo = await page.screenshot({ type: "jpeg", quality: 85 });
  await page.setContent(`<body style="font-family:sans-serif;padding:40px">
    <h1>Companhia de Energia Exemplo</h1><p>Conta de luz</p><p>Cliente: MARIA DA SILVA EXEMPLO</p>
    <p>Rua das Flores, 100, Setor Exemplo, Goiânia GO, 74000-000</p>
    <p>Valor: R$ 123,45 · Documento de exemplo, pessoa inventada.</p></body>`);
  const bill = await page.pdf({ format: "A4" });
  return { photo, bill };
}

test("jornada 5: a página do cliente no celular", async ({ inventados, abrir }) => {
  test.skip(test.info().project.name !== "celular", "a página do cliente é a do celular");
  const { sql, tag } = inventados;
  const firmName = `Prado Antunes Advocacia ${tag}`;
  const owner = await inventados.person("socia", "Helena Prado Exemplo");
  const org = await inventados.firm(owner, firmName);
  await sql`insert into core.firm_areas (org_id, law_area, name, source) values (${org}, 'consumidor', 'Consumidor', 'person')`;

  // The firm, on a computer: a case opened by hand and the client's link made and copied on its card.
  const office = await abrir("computador", { permissions: ["clipboard-read", "clipboard-write"] });
  const p = await office.newPage();
  const { photo, bill } = await documents(await office.newPage());
  await signIn(p, owner, "/casos/novo");
  await press(p.getByRole("button", { name: "Preencher à mão" }));
  const area = p.getByLabel("De que é o caso");
  if (await area.count()) await area.selectOption({ label: "Consumidor" });
  await p.getByLabel("Nome completo").fill("Maria da Silva Exemplo");
  await p.getByLabel("CPF").fill("52998224725");
  await p.getByLabel("WhatsApp").fill("62999990000");
  await press(p.getByRole("button", { name: "Abrir o caso" }));
  await p.waitForURL((url) => /^\/casos\/[0-9a-f-]{36}$/u.test(url.pathname));
  const caseId = new URL(p.url()).pathname.split("/")[2]!;
  const linkCard = p.locator("section", { has: p.getByRole("heading", { name: "O link do cliente" }) });
  await press(linkCard.getByRole("button", { name: "Fazer o link" }));
  const field = linkCard.getByLabel("Endereço do link");
  await expect(field).toBeVisible();
  const address = await field.inputValue();
  expect(address, "a link of the right shape").toMatch(/\/c\/[A-Za-z0-9_-]{32}$/u);
  await press(linkCard.getByRole("button", { name: "Copiar o link" }));
  await expect(linkCard.getByText("Link copiado. Cole na conversa com o cliente.")).toBeVisible();

  // The client, on a phone, with no session.
  const phone = await abrir("celular");
  const m = await phone.newPage();
  const tracked: string[] = [];
  m.on("request", (request) => {
    if (TRACKER.test(request.url())) tracked.push(new URL(request.url()).hostname);
  });
  await m.goto(address);
  await expect(m.getByText("Olá, Maria")).toBeVisible();
  const page = await m.locator("body").innerText();
  expect(page, "the client is greeted by the first name alone").not.toContain("Silva");
  expect(page, "in the firm's name").toContain(firmName);
  expect(page, "never OneJur's").not.toMatch(/OneJur/iu);
  expect(await m.title()).not.toMatch(/OneJur/iu);
  await expect(m.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/u);
  await expect(m.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
  expect(await trackers(m), "no tracker on the client's page").toEqual([]);
  await expect(m.getByText("Falta de você")).toBeVisible();
  expect(await fitsWidth(m), "fits the phone").toBe(true);
  await checkScreen(m, "a página do cliente");

  // The client sends what the case asks.
  const item = (name: string) => m.locator("li", { hasText: name });
  const received = /Recebido\. Obrigado\.|Recebido\. O escritório está conferindo\.|Recebido e conferido\./u;
  await item("Documento de identidade").locator('input[type="file"]').setInputFiles({
    name: "identidade.jpg",
    mimeType: "image/jpeg",
    buffer: photo,
  });
  await expect(item("Documento de identidade").getByText(received).first()).toBeVisible({ timeout: 60_000 });
  await item("Comprovante de endereço").locator('input[type="file"]').setInputFiles({
    name: "conta.pdf",
    mimeType: "application/pdf",
    buffer: bill,
  });
  await expect(item("Comprovante de endereço").getByText(received).first()).toBeVisible({ timeout: 60_000 });
  await checkScreen(m, "a página do cliente depois do envio");

  // The worker on the server measures and checks each file (the stand-in AI until the key: whatever it says).
  const checked = await until(
    () => sql<{ state: string }[]>`select state from docs.case_documents where case_id = ${caseId}`,
    (rows) => rows.length === 2 && rows.every((row) => !["sending", "checking"].includes(row.state)),
    180,
  );
  expect(checked.map((row) => row.state).sort(), "both files checked by the worker").toHaveLength(2);
  expect(checked.every((row) => !["sending", "checking"].includes(row.state))).toBe(true);
  await m.reload();
  await expect(m.getByText("Olá, Maria")).toBeVisible();
  await checkScreen(m, "a página do cliente depois da conferência");

  // A messenger's preview robot gets nothing of the case, and its visit is not counted.
  const robot = await phone.request.get(address, { headers: { "user-agent": "WhatsApp/2.24.1 A" } });
  expect(robot.status()).toBe(200);
  const html = await robot.text();
  expect(html, "nothing of the client").not.toContain("Maria");
  expect(html, "nothing of the firm").not.toContain(firmName);

  // The firm ends the link: the page says so, in the firm's name, with nothing of the case.
  await p.reload();
  await press(linkCard.getByRole("button", { name: "Encerrar o link" }));
  // Ending it once took more than 15 s while three journeys ran at once: the database says when it ended.
  const open = await until(
    () =>
      sql<{ n: number }[]>`
        select count(*)::int as n from cases.client_link_state where case_id = ${caseId} and ended_at is null`.then(
        (rows) => rows[0]?.n ?? 0,
      ),
    (n) => n === 0,
    60,
  );
  expect(open, "the link ended").toBe(0);
  await expect(linkCard.getByText("O cliente ainda não tem o link do caso.")).toBeVisible({ timeout: 30_000 });
  await m.goto(address);
  await expect(m.getByText("Este link foi encerrado")).toBeVisible();
  const ended = await m.locator("body").innerText();
  expect(ended).toContain(firmName);
  expect(ended).not.toContain("Maria");
  await checkScreen(m, "o link encerrado");
  expect(tracked, "no request to a tracker").toEqual([]);
});
