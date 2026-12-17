import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  fieldVerdict,
  formatMetric,
  judgeSpeed,
  labVerdict,
  SPEED_LIMITS,
  speedEvidence,
  speedFindings,
} from "./speed.ts";
import type { LabData, LabOpportunity, SpeedMeasured, SpeedResult } from "./types.ts";

/** The verdict of a page's speed by Google's published limits, and how it is said. */

const ORIGIN = "https://www.escritorio-exemplo.test";
const HOME = `${ORIGIN}/`;
const labelOf = (url: string) => (url === HOME ? "A página inicial" : new URL(url).pathname);

function lab(score: number | null, over: Partial<LabData> = {}): LabData {
  return {
    performanceScore: score,
    lcp: { value: 1800, score: 95 },
    cls: { value: 0.02, score: 100 },
    tbt: { value: 80, score: 98 },
    fcp: { value: 1200, score: 90 },
    error: null,
    lighthouseVersion: "12.8.2",
    ...over,
  };
}

const HINTS: LabOpportunity[] = [
  { id: "render-blocking-insight", title: "Solicitações de bloqueio de renderização", savings: { LCP: 900, FCP: 900 } },
  { id: "unused-javascript", title: "Reduza o JavaScript não usado, 120 KiB", savings: { LCP: 300, TBT: 0 } },
  { id: "layout-shift-culprits", title: "Causas da troca de layout", savings: { CLS: 0.2 } },
  { id: "image-delivery-insight", title: "Melhore a entrega de imagens", savings: { LCP: 450 } },
  { id: "long-tasks", title: "Evite tarefas longas na linha de execução principal", savings: { TBT: 250 } },
];

function measured(over: Partial<SpeedMeasured> = {}): SpeedMeasured {
  return {
    outcome: "measured",
    url: HOME,
    strategy: "mobile",
    analyzedAt: "2026-12-04T13:20:11.512Z",
    fieldSource: "page",
    field: { lcpMs: 2000, inpMs: 150, cls: 0.05 },
    lab: lab(92),
    opportunities: HINTS,
    accessibility: null,
    ...over,
  };
}

describe("the limits", () => {
  it("a field metric is good up to and including its limit, poor above the second", () => {
    assert.equal(fieldVerdict("lcp", 2500), "good");
    assert.equal(fieldVerdict("lcp", 2501), "needs_improvement");
    assert.equal(fieldVerdict("lcp", 4000), "needs_improvement");
    assert.equal(fieldVerdict("lcp", 4001), "poor");
    assert.equal(fieldVerdict("inp", 200), "good");
    assert.equal(fieldVerdict("inp", 201), "needs_improvement");
    assert.equal(fieldVerdict("inp", 500), "needs_improvement");
    assert.equal(fieldVerdict("inp", 501), "poor");
    assert.equal(fieldVerdict("cls", 0.1), "good");
    assert.equal(fieldVerdict("cls", 0.11), "needs_improvement");
    assert.equal(fieldVerdict("cls", 0.25), "needs_improvement");
    assert.equal(fieldVerdict("cls", 0.26), "poor");
    assert.deepEqual([SPEED_LIMITS.field.days, SPEED_LIMITS.field.percentile], [28, 75]);
  });

  it("a Lighthouse score is good from 90 and poor below 50", () => {
    assert.equal(labVerdict(100), "good");
    assert.equal(labVerdict(90), "good");
    assert.equal(labVerdict(89), "needs_improvement");
    assert.equal(labVerdict(50), "needs_improvement");
    assert.equal(labVerdict(49), "poor");
    assert.equal(labVerdict(0), "poor");
  });

  it("a metric is written as a person in Brazil reads it", () => {
    assert.equal(formatMetric("lcp", 3100), "3,1 s");
    assert.equal(formatMetric("inp", 180.4), "180 ms");
    assert.equal(formatMetric("cls", 0.04), "0,04");
    assert.equal(formatMetric("tbt", 1230), "1.230 ms");
    assert.equal(formatMetric("lcp", Number.NaN), "");
  });
});

describe("judgeSpeed", () => {
  it("the page's own field data decides when it has LCP and CLS, and a page with every metric good passes", () => {
    const judged = judgeSpeed(measured());
    assert.deepEqual([judged.basis, judged.verdict, judged.assessment], ["page", "good", "passes"]);
    assert.deepEqual(judged.weak, []);
    assert.deepEqual(judged.hints, [], "a good page gets no hints");
  });

  it("one poor metric makes it poor; INP missing does not stop the assessment", () => {
    const poor = judgeSpeed(measured({ field: { lcpMs: 4200, inpMs: 150, cls: 0.05 } }));
    assert.deepEqual([poor.verdict, poor.assessment], ["poor", "fails"]);
    assert.deepEqual(poor.weak, ["lcp"]);
    const noInp = judgeSpeed(measured({ field: { lcpMs: 2000, inpMs: null, cls: 0.05 } }));
    assert.deepEqual([noInp.basis, noInp.verdict, noInp.assessment], ["page", "good", "passes"]);
  });

  it("the origin's data says origin; without LCP or CLS the lab decides; a lab error decides nothing", () => {
    assert.equal(
      judgeSpeed(measured({ fieldSource: "origin", field: { lcpMs: 3000, inpMs: 150, cls: 0.05 } })).basis,
      "origin",
    );
    const noCls = judgeSpeed(measured({ field: { lcpMs: 2000, inpMs: 150, cls: null }, lab: lab(45) }));
    assert.deepEqual([noCls.basis, noCls.verdict, noCls.assessment], ["lab", "poor", "no_data"]);
    const labOnly = judgeSpeed(
      measured({ fieldSource: "lab_only", field: null, lab: lab(70, { lcp: { value: 4800, score: 30 } }) }),
    );
    assert.deepEqual([labOnly.basis, labOnly.verdict], ["lab", "needs_improvement"]);
    assert.deepEqual(labOnly.weak, ["lcp"]);
    const broken = judgeSpeed(
      measured({ fieldSource: "lab_only", field: null, lab: lab(null, { error: "a página não carregou" }) }),
    );
    assert.deepEqual([broken.basis, broken.verdict], [null, null]);
  });

  it("the hints take, for each weak metric in turn, the audit that saves it the most, until three", () => {
    const judged = judgeSpeed(measured({ field: { lcpMs: 3000, inpMs: 300, cls: 0.2 } }));
    assert.deepEqual(judged.weak, ["lcp", "inp", "cls"]);
    // LCP's largest, INP's (through TBT), CLS's
    assert.deepEqual(judged.hints, [
      "Solicitações de bloqueio de renderização",
      "Evite tarefas longas na linha de execução principal",
      "Causas da troca de layout",
    ]);
    const onlyLcp = judgeSpeed(measured({ field: { lcpMs: 3000, inpMs: 150, cls: 0.05 } }));
    assert.deepEqual(onlyLcp.hints, [
      "Solicitações de bloqueio de renderização",
      "Melhore a entrega de imagens",
      "Reduza o JavaScript não usado, 120 KiB",
    ]);
  });
});

describe("speedEvidence and speedFindings", () => {
  it("says the field data with its limits, its window and whose it is, in plain words", () => {
    const result = measured({ field: { lcpMs: 3100, inpMs: 180, cls: 0.04 } });
    const text = speedEvidence(result, judgeSpeed(result), "A página inicial");
    assert.equal(
      text,
      "A página inicial, no celular: LCP 3,1 s (precisa melhorar, acima de 2,5 s e até 4 s), INP 180 ms (bom, até 200 ms), CLS 0,04 (bom, até 0,1). Dados reais de quem visitou a página com o Chrome nos 28 dias até 2026-12-04, no percentil 75. O teste do Google aponta: Solicitações de bloqueio de renderização; Melhore a entrega de imagens; Reduza o JavaScript não usado, 120 KiB.",
    );
  });

  it("says the whole site when the data is the origin's, and the lab score when there is no field data", () => {
    const origin = measured({
      fieldSource: "origin",
      field: { lcpMs: 4500, inpMs: null, cls: 0.05 },
      opportunities: [],
    });
    assert.match(
      speedEvidence(origin, judgeSpeed(origin), "/contato"),
      /^O site todo, no celular: LCP 4,5 s \(ruim, acima de 4 s\), INP sem dados suficientes, CLS 0,05 \(bom, até 0,1\)\. Dados reais de quem visitou o site .* \/contato não tem visitas suficientes para ter dados próprios\.$/,
    );
    const labOnly = measured({
      fieldSource: "lab_only",
      field: null,
      strategy: "desktop",
      lab: lab(42, { lcp: { value: 4800, score: 30 } }),
      opportunities: [],
    });
    assert.equal(
      speedEvidence(labOnly, judgeSpeed(labOnly), "A página inicial"),
      "A página inicial, no computador: nota 42 de 100 (ruim, abaixo de 50) no teste de laboratório do Google, num aparelho simulado, sem dados reais suficientes da página e do site. LCP 4,8 s (ruim), CLS 0,02 (bom), TBT 80 ms (bom).",
    );
  });

  it("a finding per slow page, the origin's said once per device, a good page none, and a failure reported without a finding", () => {
    const originSlow = (url: string): SpeedMeasured =>
      measured({ url, fieldSource: "origin", field: { lcpMs: 3000, inpMs: 150, cls: 0.05 } });
    const results: SpeedResult[] = [
      measured({ field: { lcpMs: 4200, inpMs: 150, cls: 0.05 } }),
      originSlow(`${ORIGIN}/contato`),
      originSlow(`${ORIGIN}/sobre`),
      measured({ url: `${ORIGIN}/areas`, strategy: "desktop" }),
      {
        outcome: "limit",
        url: HOME,
        strategy: "desktop",
        detail: "o Google recusou o teste sem chave, por limite de uso (429)",
      },
    ];
    const { reports, findings } = speedFindings(results, labelOf);
    assert.equal(reports.length, 5);
    assert.deepEqual(
      findings.map((finding) => [finding.id, finding.page]),
      [
        ["speed_poor", "A página inicial"],
        ["speed_needs_improvement", null],
      ],
    );
    assert.deepEqual(reports.at(-1), {
      url: HOME,
      strategy: "desktop",
      outcome: "limit",
      basis: null,
      verdict: null,
      analyzedAt: null,
      field: null,
      lab: null,
      hints: [],
      detail: "o Google recusou o teste sem chave, por limite de uso (429)",
    });
    assert.equal(reports[3]!.verdict, "good");
    const broken = speedFindings(
      [measured({ fieldSource: "lab_only", field: null, lab: lab(null, { error: "a página não carregou" }) })],
      labelOf,
    );
    assert.deepEqual(broken.findings, []);
    assert.equal(broken.reports[0]!.detail, "o teste de laboratório do Google deu erro (a página não carregou)");
  });
});
