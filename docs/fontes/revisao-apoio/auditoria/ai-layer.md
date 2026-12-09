# ONE review · The AI layer: tokens, latency and storage

Scope: `packages/ai`, `apps/web/src/lib/ai/*`, the 49 call sites of `runFirmTask`, the tasks and prompt versions in the migrations, and the live counts in the facts files. Read-only; nothing was run against a model or the database. Token figures are estimates from character counts (about 3 to 3.5 characters per token in Portuguese) unless a source is named. Prices and API limits come from the Claude API reference cached 2026-11-03 (Opus 5.5 $4/$20 per MTok, Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50; cache read 0.05x on Opus/Sonnet 5.5, cache write 1.25x for 5 min and 2x for 1 h; Batches 50% off; minimum cacheable prefix 512 tokens on the 5.5 models).

## 1. The short answer

The AI layer is **not** where the money goes today: 1,077 runs were started in seven weeks (`start_ai_run`, rpc_calls.json), 772 are still on record. The model bill is small. What the AI layer costs today is **database work around each model call**:

- about **142,000 polling RPCs** (13 `claim_*` functions, one per kind of AI work, every clock beat) to find those ~1,077 runs: 132 polls per run, 4,779 s of database time, 14% of everything the service role spent (33,216 s);
- **4 to 6 PostgREST round trips per model call** (claim, read the work, `start_ai_run`, `finish_ai_run`, `record_*`, often an `apply_*`), each 120 to 220 ms away;
- **three rows per run** (`ai_runs`, `ai_spend`, `audit_events`), plus an approval when one waits;
- a person's screen polling `case_pulse` every 1.5 to 2 s (372 ms each) for as long as a model writes.

The token side is designed for correctness, not for cost: no prompt caching, no batch lane, no reuse by input hash, the same document or publication sent to two or three tasks, nothing streamed to a person. None of it hurts at 5 firms. All of it scales linearly with a mass-litigation firm, so it is the part to redesign before volume arrives.

## 2. What exists

| Piece | Where | Size |
|---|---|---|
| Providers behind `ChatProvider` | `packages/ai/src/providers/{anthropic,gemini,openai,openrouter}.ts` | 206 / 178 / 257 / 210 lines |
| Executor `runAiTask` over a `RunStore` | `packages/ai/src/runs.ts` | 237 lines |
| App entry `runFirmTask`, store over RPC | `apps/web/src/lib/ai/executor.ts`, `run-store.ts` | 57 / 117 lines |
| Health of the provider account (circuit breaker) | `apps/web/src/lib/ai/health.ts`, migration 0255 | 195 lines |
| Tasks, versions, runs, approvals, autonomy | `0016_ai_runs.sql` (1,243 lines), `0043`, `0212`, `0367`, `0372` | 49 functions named `ai_*`, `*approval*`, `*autonomy*`, `*prompt*` live |
| Call sites of `runFirmTask` | 34 files | 49 call sites, 33 with an idempotency key, 16 without |
| Live data | db-facts.md | `ai_tasks` 51, `prompt_versions` 114 (0.6 MB), `ai_runs` 772 (1.3 MB), `ai_spend` 752 (0.5 MB), `approvals` 17 |

## 3. Q1 · Inventory of the tasks

Parsed from the 157 inserts into `ai_tasks`/`prompt_versions` in 91 migrations (51 tasks, 113 versions found; the live table has 114). "sys" is the system prompt in characters; effort "default" means the version sets none.

| Family (tasks) | Model · effort · max_tokens | Context sent | Trigger |
|---|---|---|---|
| **Conversation**: `atendimento.conversa` | Sonnet · low · 900 · sys 6.1k | last 30 messages (2,000 chars each, identifiers masked), cases, firm profile (`agent.ts:566`) | webhook, after a 5.5 s gather (`agent-work.ts:2832`); sweep as fallback |
| `atendimento.entrada`, `.duvida` | Sonnet · **default (high)** · 600 / 700 | conversation + known facts | same turn, before `conversa` |
| `atendimento.assunto`, `.triagem`, `.arquivo.tipo`, `.entrevista.resposta`, `.funil`, `.retomada` | Haiku · default · 200 to 800 | conversation (30 msgs) or one file | same turn / funnel sweep / follow-up sweep |
| `atendimento.sugestao`, `inicio.resumo_noite` | Sonnet · low · 700 / 1,200 | conversation / the night's counts | **a person's click, inside a server action** |
| **Documents**: `caso.documento.conferencia` | Sonnet · low · 4,096 · sys 5.8k | photo reduced to 1,568 px, or the **whole PDF** in base64 (`documents-work.ts:163`) | upload, then sweep |
| `caso.documento.leitura`, `caso.protocolo.leitura`, `parceiro.documento.leitura`, `financeiro.*.leitura` (4), `equipe.*.leitura` (2), `tarefas.pop.leitura`, `caso.custo.leitura`, `financeiro.extrato.pdf` | Sonnet · low · 500 to 16,000 | one file, whole | mostly **a person's click in a request**; agency reading by sweep |
| `vaga.curriculo.leitura` | Sonnet · low · 1,500 | a résumé | sweep |
| **Publications**: `publicacao.triagem` | Haiku · default · 4,096 | head 5,000 + tail 4,000 chars of the text | DJEN capture, then sweep |
| `publicacao.prazo`, `.audiencia` | Sonnet · low · 800 | the same text again + acts | after triage |
| `publicacao.acao`, `caso.peca.fatos_cliente` | Sonnet · **default (high)** · 1,200 / 1,500 | the same text again / a piece | after triage / sweep |
| **Pieces**: `caso.peca.minuta` | **Opus** · medium · 16,000 · sys 9.1k | firm template + case facts + up to **60,000 chars of library** (`drafts.ts:461`) + defence PDF | lawyer or ONE; each revision resends all |
| `caso.relato.cronologia` | Sonnet · medium · 8,000 | transcript + trip + earlier versions | after the statement |
| `caso.relato.transcricao` | **Gemini 3.6 Flash** · 16,000 | audio | after the statement |
| `audiencia.preparo`, `.resultado` | Sonnet · medium 6,000 / default 500 | hearing facts / a report | sweep / WhatsApp |
| **Library**: `biblioteca.modelo.marcacao` | Sonnet · medium · 16,000 · **sys 18.3k** | every paragraph of a model | a person's import, worked by sweep |
| `biblioteca.modelo.transcricao` | Haiku · 32,000 | a PDF | same |
| **Court robot**: `protocolo.tela`, `consulta.tela` | Sonnet · low · 4,000 · **sys 13.8k / 6.1k** | the whole screen structure + path (30 screens) + done list, **once per screen reading**, up to 40 screens x 12 readings (`runner.ts:251,180`) | a filing batch |
| `protocolo.classe` | Sonnet · low · 400 | case facts | case advance |
| **Firm setup**: `escritorio.personalidade`, `.roteiro` | Sonnet · **default (high)** · 3,000 / 8,000 | answers + PDFs | on request, by sweep |
| **Marketing**: `conteudo.temas`, `.pauta`, `.leitura_oab`, `site.pagina`, `.secao`, `.pautas`, `.artigo`, `marketing.canal_custo` | **Haiku** (copied from `atendimento.funil`, `0383:1449`, `0384:1838`) · default · 300 to 4,000 | 30 days of questions / the firm's facts | sweeps |
| `financeiro.extrato.categorizacao` | Haiku · 4,000 | statement lines | sweep |
| `plataforma.verificacao` | Opus · low | a fixed sentence | operator |

Volume proxies from rpc_calls.json: `record_publication_triage` 370, `record_conversation_turn` 246, `record_document_processed` 89, `record_draft_work` 82, `record_publication_action` 69, `record_publication_reading` 61, `record_template_import` 52, `record_pax_document_reading` 41, `record_statement_work` 25. A per-task split of `ai_runs` was not in the dumps: not verified.

## 4. Findings

### F1 · Thirteen private queues polled every beat (design)
Each kind of AI work has its own `claim_*` function, its own claim columns on the domain row and its own `record_*` function: 52 `claim_*` and 107 `record_*` functions live (functions.json). `claim_publication_triage` (`0028_publications.sql`) is typical: on every call it first runs an `UPDATE` to release stale claims, then scans `publications` (54 columns, 20 indexes, 11 triggers) for `ai_category is null`. The clock called it 14,051 times for 370 triages. Summed over the AI queues (conversation turns 18,647; triage 14,051; documents 13,797; drafts 13,791; readings 13,773; statements 13,731; template imports 12,569; agency readings 12,069; categorization 8,478; fact checks 8,028; scripts 4,627; personality 4,627; actions 4,203): **142,391 calls, 4,779 s**. Five workers also read `prompt_versions` directly to ask "is there a key" before claiming (`triage-work.ts:41` and four more): 48,073 reads. This would recur at any size; the tiny host only makes each poll slower.

### F2 · No reuse by input: the hash is written and never read (design)
`ai_runs.input_hash` is computed for every run (`runs.ts:161`) and has **no reader and no index**: the only occurrences in 376 migrations are the column and the two inserts (`0016:553`, `0212:436`, `0367:627`). Idempotency is by a caller's key, and most keys carry the **claim number** (`triagem:<publication>:<claim>`, `leitura:…:<claim>`, `acao:…:<claim>`, `<conversation>:<claim>`, `fatos:…:<claim>`). A worker cut after the model answered and before `record_*` leaves the claim to expire (15 min); the next claim is a new key and the model is asked again for the identical input. Drafts (`run_key` from the database) and documents (`doc:<id>:<sha>:<attempt>`) do it right. 16 of 49 call sites pass no key at all; 11 of them are a person's click, so reading the same PDF twice is two paid calls. A mass-litigation firm receives the same boilerplate DJEN text on hundreds of lawsuits: `publicacao.triagem` hashes `{court, kind, documentType, className, body}` with no id, so identical texts already hash identically and nothing uses it.

### F3 · No prompt caching, and the request shape forbids it (design)
`packages/ai/src/providers/anthropic.ts` sends `system` as a plain string and never sets `cache_control` (grep: zero hits in `packages/ai` and `apps/web/src/lib`). The provider reads `cache_read_input_tokens` and `cache_creation_input_tokens` (`anthropic.ts:47`), but `run-store.ts:93` passes only `tokens_in`, `tokens_out` and audio to `finish_ai_run`, and `ai_spend_cost` (0043) has no cache rate: turning caching on today would make the ledger under-report. Where it would pay:
- the **court robot**: a 13.8k-char system prompt (about 4,200 tokens, estimate) resent on every screen reading, tens of times within minutes, with the screen history rebuilt rather than appended;
- the **conversation**: 6.1k chars of instructions on every turn, and `canonicalJson` sorts keys alphabetically, so the firm's stable `perfil` lands after the volatile `mensagens`;
- the **draft**: the briefing puts template, then facts, then the 60,000-char library last (`drafts.ts:533`), so the largest stable block sits behind the most volatile one, and each revision pays for it again on Opus;
- bursts of triage after a DJEN capture (up to 10 right after it, `triage-work.ts:146`).

### F4 · The same content is sent to two or three tasks
A file received on WhatsApp goes whole to `atendimento.arquivo.tipo` (`agent-work.ts:516`) and then again to `caso.documento.conferencia` (`documents-work.ts:183`). A publication's text goes to `publicacao.triagem`, then `publicacao.prazo` or `.audiencia`, then `publicacao.acao` (`triage-work.ts:201`, `reading-work.ts:207`, `action-work.ts:85`): three calls, three system prompts, the same 9,000 characters. One inbound message can run `assunto`, then `entrada` or `triagem`, then `conversa`, and the funnel sweep reads the same 30 messages once more for `atendimento.funil` (`funnel-work.ts`). Each call also pays its own 4 to 6 database round trips (F1).

### F5 · Nobody sees a model write
`streamChat` has one caller: the account health check (`health.ts:96`). Every answer is a structured JSON read whole. Where a person waits inside a request: `suggestReply` (`attendance-actions.ts:282`), `summarizeNight` (`summary-actions.ts:88`), the readings of finance, payroll, admission, POP and fee documents (`finance/document-actions.ts:124,192,249`, `team/payroll-actions.ts:130`, `team/actions.ts:154`, `tasks/pop-document-actions.ts:72`, `cases/fees-actions.ts:210`, `document-prefill-work.ts:96`), the passenger's upload on the client link (`document-prefill-work.ts:62`), the attendant's test phone, and each screen of the extension's filing (`api/extensao/v1`, `maxDuration` 60). They see a spinner until the whole answer lands; the provider allows 90 s and one retry (`anthropic.ts:70`), so the worst case is 180 s behind a button. A draft (Opus, up to 16,000 tokens, 240 s) is written inside `after()` of a serverless request (`soon.ts`) while the case screen polls `case_pulse`: about 120 to 160 polls of 372 ms for one draft (host-facts.md), roughly 50 s of database time to show "ONE is writing".

### F6 · Effort left at the default on a small cap
Seven Sonnet tasks set no effort (`atendimento.entrada` 600 tokens, `atendimento.duvida` 700, `audiencia.resultado` 500, `publicacao.acao` 1,200, `caso.peca.fatos_cliente` 1,500, `escritorio.personalidade`, `escritorio.roteiro`). On Sonnet 5.5 the default is `high`, and thinking is spent from the same `max_tokens` (the package README says so). Two of them sit in the conversation path, where they add latency for the passenger and risk `output_truncated`, which the triage and reading workers retry with the same cap. How many runs ended truncated was not in the dumps: not verified.

### F7 · Tier choices
- **Sonnet where Haiku would likely do** (20x cheaper per token): the plain field readings (`caso.documento.leitura`, `caso.protocolo.leitura`, `financeiro.nota.leitura`, `caso.custo.leitura`, `equipe.admissao.leitura`, `audiencia.resultado`). To be decided by measurement: `admin_ai_task_accuracy` already exists for it.
- **Haiku where it may hurt**: the firm's public site pages and articles, the content piece and its OAB reading inherited Haiku from the funnel reader by `select … from prompt_versions where task = 'atendimento.funil'`, not by a choice. `conteudo.pauta` is at version 5 with a measured-width fitting loop in code and up to two correction rounds plus shorten rounds (`content-work.ts:294,315`): several cheap calls and much engineering to hold a small model to a format.
- **Keep**: Opus for the piece, Sonnet for deadlines, hearings and the document check, Haiku for triage and routing.
- Production has `ANTHROPIC_API_KEY` only (CLAUDE.md); `caso.relato.transcricao` names Gemini, so an audio account would fail as `provider_not_configured` there. Not verified (the environment was not read).

### F8 · What a run stores
The input is never stored, only its hash: right for privacy. The **whole output** is stored in `ai_runs.output` with no retention: 72 migrations reference `ai_runs`, because the database functions read the answer from the run (the worker passes only ids). So a transcript, a piece or an identity reading lives twice (the run and the domain row) and for ever, and is copied by the daily backup. `erase_person` nulls the outputs of a person's documents and statements (`0139:169`) but not the runs about their conversation, interview or drafts. `ai_spend` (752 rows) is a 1:1 copy of the cost columns of `ai_runs` (772), and `finish_ai_run` also writes an `audit_events` row per run. `record_ai_spend` (0014, from the previous product) has no caller. Runs of payroll, finance and résumé readings are hidden from the team by marking the task `shadow`, a flag whose other meaning is "watches, takes no effect".

### F9 · No spend control per firm
There is no cap, budget or alert on AI per firm or per tier: `usage_ledger` measures cases, seats and WhatsApp numbers only (`0202:209`); `ai_spend` is read only by the operator console. What exists is per-activity throttles as data (`conversation_agent.answers_per_hour` 20, `document_prefill.per_day` 200, `template_imports.per_day` 20, `max_attempts` per queue) and the account circuit breaker. `agent-work.ts:240` also hard-codes `ANSWERS_PER_HOUR = 20` beside the setting. At the limit of a throttle the work goes to a person, which is the right degradation; at the limit of money nothing happens.

### F10 · Residue
`providers/openai.ts`, `providers/openrouter.ts` and `strict-schema.ts` (about 600 lines, 366 of tests): no prompt version names those providers. `record_ai_spend`, `ai_model_price` have no caller. `temperature: 0` is passed and never sent.

## 5. Answers to the questions

1. **Inventory**: section 3.
2. **Work done twice**: the input hash is never consulted (F2). Any queue keyed by claim number can ask again after a cut worker; 16 call sites have no key; the same content goes to several tasks (F4).
3. **Caching, batch, tiers**: no caching and a request shape that defeats it (F3); no use of the Batches API although most runs are nobody's wait (first reading of 30 days of publications, portfolio import, content, site, costs, theses, funnel); tiers in F7.
4. **A person waiting**: F5, twelve call sites plus the extension, always a spinner.
5. **Storage**: F8.
6. **Spend controls**: F9.

## 6. What to keep

- Tasks and prompt versions as immutable data, a module pinning its versions (`0212`, `0367`): the owner's decision, and well built.
- `runAiTask` over a store interface, never throwing, never handed a database client; failures as short codes that never echo the input.
- The input hashed and never stored; identifiers masked before any text leaves (`maskIdentifiers`, `case_text_for_ai`), names replaced by numbered marks and put back by the database.
- Usage reported before the failure checks, an unpriced model recorded as unpriced, the estimate of a stream cut half way (`anthropic.ts:167`).
- The account circuit breaker (0255) and `soonAi`.
- Images reduced to 1,568 px before the model; the library budget that drops a source whole rather than cutting it.
- Autonomy per firm and per decision with deterministic sampling by run id; the citation gate on a piece; rules as code after the model (`judgmentOf`, `checkMessage`).
- The learned screen map that skips the model (`runner.ts:313`), once maps are trusted.

## 7. From scratch

**One job table, one worker, three lanes.** `ai_jobs(org, task, subject, input_ref, input_hash, lane, state, attempts, run_after, result_run)` replaces the claim columns scattered over the domain tables. One `claim_ai_jobs(lane, n)` with `for update skip locked`, woken by the insert (a notify, or the request's own `after`) and by one poll per beat as the safety net: about 1 poll per beat instead of 13 (roughly -90% of the 142k calls). The worker is a long-lived process on the VPS that already runs the clock, so a 4-minute draft no longer lives inside a serverless request.

- **interactive** lane: a person or a passenger waits; runs at once, streams.
- **background** lane: owed within minutes (triage of today's capture, a document check).
- **batch** lane: nobody waits (backfills, imports, content, site, costs, theses): Message Batches, 50% off, results joined by `custom_id` = job id.

**Idempotency by content.** Key = `hash(task, prompt_version, input_hash)` within the firm. Before a call, a succeeded run with the same key is the answer. A re-claim costs nothing, and identical boilerplate publications are read once per firm.

**One call per piece of content.** "Read this document" returns kind, check and fields; "read this publication" returns category, deadline or hearing, and what it asks; a conversation turn returns route, reply and funnel stage. A small model answers first and escalates only the cases it marks unsure. Estimate: 40 to 60% fewer calls on documents, publications and conversation.

**A cacheable request.** System prompt and schema as a marked prefix (1 h TTL on the conversation and the robot); user content ordered stable first (firm profile, library, template, then facts and messages); the robot's filing as an append-only exchange. Cache tokens recorded and priced. Estimate: 30 to 40% of input cost on conversation turns, 50 to 70% on the robot, the library's share on every revision of a piece.

**Two round trips per run.** The claim returns the job, the prompt (versions cached in the worker by id: they are immutable) and the payload; one `finish_ai_job` records the run, prices it, applies the answer through the task's own function and queues the next job, in one transaction. From 4 to 6 trips to 2.

**Streaming where a person waits.** The suggestion, the night summary and the piece stream as text into the screen; the structured part (citations, flags) comes in a short second answer or a trailing block. The case screen follows the stream, not a 1.5 s poll.

**What the database keeps.** `ai_runs` partitioned by month: task, version, model, effort, input hash, tokens (cache included), cost, status, subject. The output goes to the domain row at finish and stays on the run only while an approval waits or for a short window (30 days, a setting), so erasure and retention are one rule. `ai_spend` becomes a daily rollup per firm and task. A visibility class on the task replaces the double meaning of `shadow`.

**Spend as data.** A monthly AI allowance per tier (the owner's "AI included in a tier"), checked inside the claim: warn at 80%, at the limit the batch and background lanes wait and the interactive lane hands the work to a person, said as such on the screen. A token count before any call above a size.

## 8. What only hurts because the host is tiny

The 56 ms and 131 ms means of `start_ai_run` and `finish_ai_run`, the 77 s schema cache load that 2,057 functions cause, the cost of each empty poll. A larger host in São Paulo shrinks them; it does not remove the 132 polls per run, the repeated content, or the missing cache, batch and budget.
