# Coverage check of final-design.md (key: coverage)

Checked on 2026-12-08 against REVIEW/findings-full.json (192 findings), REVIEW/design/final-design.md (372 lines, read whole) and the repository at C:/AppsProjects/one (read-only; HEAD 271778cd plus other sessions' uncommitted edits in components/product/art-*.tsx and lib/content-art/paint.ts, which I did not judge). Helper files of mine in this folder: coverage-map.mjs (the mapping as data), coverage-check.mjs (joins it to the audit's ids), coverage-latest-def.mjs (latest definition of each function in the migrations), coverage-findings-compact.txt.

## 1. Result in short

- 151 findings of impact high (62) or medium (89) mapped. Covered: 113. Answered by a not-doing with its reason: 29. Partial: 8. Uncovered: 0. Refuted, needing no answer: 1 (migrations-and-tests-8).
- Section 9: every one of items 1 to 11 needs a condition. Item 9 states its own; for the others the condition is missing or incomplete. The worst are item 11 (the listed scope removes pages and a table that live code and the test court use), item 6 (two of the "needless" grants are needed, two functions belong to work in progress, and the item contradicts the design's own expand-only rule) and item 10 (a trigger on public.files is left out).
- 20 contradictions or unsupported sums inside the document or against the audit and the repository (section 4 below).
- Row 10 of section 8 is not complete (section 5 below).

## 2. The mapping, finding by finding (high and medium)

| Finding | Impact | Status | Where answered | How, and what is missing |
|---|---|---|---|---|
| db-schema-1 | high | not doing, with reason | Decision 4; phase 0 item 0.5; phase 3; section 10 (one jobs table) | The 52 queues stay; worker_wants() for the loops (0.5), work_due() once per beat (phase 3), ops.jobs for new kinds only; moving the 52 refused with a reason (risk of a lost or doubled message) |
| db-schema-2 | high | covered | Decision 6 (analytics later); phase 5; owner row 14 | Raw market decisions to analytics and the case card on the cube (phase 5); out of the nightly copy with the owner yes |
| db-schema-3 | high | covered | Decision 2; section 5 Database; phase 1 | ops.firm_marks and ops.case_marks, statement triggers into ops.mark_log, a fold, my_marks |
| db-schema-4 | medium | not doing, with reason | Decision 6; section 10 (231 fence triggers) | Triggers stay: cost unmeasured, about 22 functions rely on them alone. Not said: the gap the finding names (a firm-data table with no org_id is not checked by pgTAP 0012) |
| db-schema-5 | medium | not doing, with reason | Decision 6 rejected; section 10; section 11 item 6 | Schema per domain refused now (1,036 RPC names, every grant); reopened by the schema-cache load measured on the new host |
| db-schema-6 | medium | covered | Decision 6 (policies); phase 5 last item | Once-per-query form, generated, alone, after measurement |
| db-schema-7 | medium | not doing, with reason | Decision 6; section 10 (same-shape families) | Not merged; budgets.json freezes the family counts; one shared ledger for new features |
| db-schema-8 | medium | not doing, with reason | Section 10 (trigger chains); section 5 budgets | Not rewritten; hand-written triggers frozen at 472 |
| db-schema-9 | medium | not doing, with reason | Section 10 (17 passenger columns, wide tables); item 0.10 | No data move; only cases.module loses its default |
| db-schema-10 | medium | covered | Section 2 (not the 132 empty tables); decision 8; section 9 item 6 | Kept as the approved plan; notice_optins the only drop |
| db-functions-1 | high | not doing, with reason | Decision 6 and item 0.4 (functions as files); section 10 (hub lists) | Hub functions become files so a stale copy cannot drop a branch; their hand lists stay |
| db-functions-2 | high | covered | Decision 3; phase 5 | case_state refreshed by mark, read by lists, stock and board |
| db-functions-3 | high | covered | Decision 2; section 5 (the shadow); phase 1 | The seven pulses read marks behind pulse.mode, hash copies as shadow |
| db-functions-4 | high | not doing, with reason | Decision 4; phase 3; section 10 | Families stay; one question per beat; a harness rule refuses a new claim family |
| db-functions-5 | medium | not doing, with reason | Decision 6 rejected; section 10; section 9 item 6 | No schema split now; about 36 needless grants removed |
| db-functions-6 | medium | PARTIAL | Section 10 (unifying the rules) | General duplication refused with a reason and the comparison test kept. Missing: minority written inline in 30 SQL functions with four treatments of a missing birth date is neither fixed nor named |
| db-functions-7 | medium | not doing, with reason | Section 10 (inlinable helpers); section 11 item 2 | Cost unmeasured; day-1 planning against execution reopens it |
| db-functions-8 | medium | covered | Decision 6; item 0.4; phase 8 exit | packages/db/functions/<name>.sql, harness:check refuses a numbered redefinition |
| db-functions-9 | medium | covered | Section 7 closing note; decision 7; section 11 item 6 | Memory per connection is not claimed to fall; the path buys memory (Small) and measures it over a day |
| db-functions-10 | medium | covered | Decision 8; owner row 19 | Features built ahead of use kept; inherited stacks left to the owner; no parking of functions |
| db-functions-12 | medium | not doing, with reason | Section 10 (trigger chains); budgets (triggers frozen) | Not rewritten; count frozen |
| db-hot-paths-1 | high | covered | Item 0.6; phase 1 (my_attention, GET handler) | Header reads on drawer open, own act and every five minutes (phase 0), then only when the attention topic moves |
| db-hot-paths-2 | high | covered | Decision 2; phase 1 | Marks replace the hash |
| db-hot-paths-3 | high | covered | Phase 1 (header); phase 4 (home in groups, repeats out) | One read per part; the pulse no longer reruns the reads |
| db-hot-paths-4 | high | covered | Decision 3; section 5 read cache; phase 5; section 11 item 2 | Read cache by revision, case_state, and the day-1 measure of planning against execution |
| db-hot-paths-5 | high | covered | Decision 2; phase 1 exit; section 7 | Idle home tab at most 4 requests a minute, each a few index reads |
| db-hot-paths-6 | high | covered | Decision 7 (Small); section 7 closing note; section 11 item 6 | Memory bought, per-connection memory measured, not claimed to fall |
| db-hot-paths-7 | high | not doing, with reason | Decision 3; section 10 | SQL twin kept and rerun by the refresh; one implementation stays a from-scratch item |
| db-hot-paths-8 | medium | covered | Item 0.5; phase 3 | worker_wants() in place of the claims; converter and art drawer become lanes |
| db-hot-paths-9 | medium | covered | Phase 5 | firm_cases by keyset; case_state read by lists |
| db-hot-paths-10 | medium | covered | Phase 4 (case_top plus one read per tab; repeats out of the loaders) |  |
| db-hot-paths-11 | medium | covered | Phase 1 (entitlements off the awaited path); phase 5 (stored entitlements); section 9 item 8 |  |
| db-hot-paths-12 | medium | covered | Phase 5 (one_work_ledger with its backfill) |  |
| db-hot-paths-13 | medium | covered | Phase 3 (notices and the per-firm loops as set queries) |  |
| request-fanout-1 | high | covered | Item 0.6; phase 1 | As db-hot-paths-1; in-flight guard; no read through a server action |
| request-fanout-2 | high | covered | Phase 4 (case: 4 plus 1 per tab, 12 days) |  |
| request-fanout-3 | high | covered | Phase 4 (reference cache and repeats out); section 9 item 8 |  |
| request-fanout-4 | high | covered | Phase 4 (home in groups); item 0.6 (home no longer blanks) |  |
| request-fanout-5 | high | covered | Item 0.9; section 5 Session step 1 | getClaims locally, a deadline, three outcomes never mixed |
| request-fanout-6 | high | covered | Phase 1 (my_viewer); section 5 Session step 2 | 0 auth calls and 1 round trip before a page reads |
| request-fanout-7 | medium | covered | Phase 1; section 9 item 8 |  |
| request-fanout-8 | high | covered | Decision 2 (part store, the action answers with marks); phase 4 (double refresh out) | For converted screens only; unconverted screens keep revalidatePath |
| request-fanout-9 | medium | covered | Phase 1 (viewer handed to the shell; the bell follows the mark) |  |
| request-fanout-10 | medium | covered | Section 5 request path (reference tables cached 60 s with a tag); phase 4 |  |
| request-fanout-11 | medium | covered | Phase 4 (client_link_view, 1 read) |  |
| request-fanout-12 | medium | covered | Section 5 Session (the middleware costs no round trip; no client-set exemption) |  |
| request-fanout-13 | medium | covered | Section 5 request path; phase 4 last item (3 days) |  |
| request-fanout-14 | medium | covered | Decision 1 (one function per screen part, session under RLS) | A keep finding; the design takes that shape as the target |
| live-and-polling-1 | high | covered | Item 0.6; phase 1 |  |
| live-and-polling-2 | high | covered | Decision 2; phase 1 |  |
| live-and-polling-3 | high | covered | Decision 2; phase 1 |  |
| live-and-polling-4 | high | covered | Decision 2 (how a part is re-read); phase 1 (first part store); phase 4 |  |
| live-and-polling-5 | high | covered | Decision 2 (load at 250 tabs); section 11 item 3 |  |
| live-and-polling-6 | high | covered | Sections 1 and 2; phase 1 |  |
| live-and-polling-7 | medium | covered | Section 5 Database (bookkeeping columns in ops.mark_sources) |  |
| live-and-polling-8 | medium | covered | Item 0.5; phase 3 (the fallback asking first) | Fallback out of the header read, silent when the mark cannot be read; clock_beat written when a beat starts |
| live-and-polling-9 | medium | covered | Item 0.5 | 2 s only while a conversation is open, 10 s otherwise. The 30 s poll of a hidden tab with notices is not named |
| live-and-polling-10 | medium | covered | Phase 1; phase 4 |  |
| live-and-polling-11 | medium | covered | Phase 1 (my_attention); decision 3 |  |
| live-and-polling-12 | medium | covered | Section 5 Database (three-state declaration with a catalog test; ops.time_sources) |  |
| background-work-1 | high | covered | Decision 4; phase 3 |  |
| background-work-2 | high | covered | Item 0.5; decision 4 (the loops) |  |
| background-work-3 | medium | covered | Decision 8; phase 1 item; phase 3 | Answered, but with the superseded number (6,544 s; the verified claim is 6,026 s, 4,223 s of it sweeps) and a phase 1 step that saves nothing while firm_modules holds rows |
| background-work-4 | high | covered | Decision 4 (lanes); phase 3 (3 days) |  |
| background-work-5 | medium | covered | Item 0.5 |  |
| background-work-6 | high | covered | Item 0.5 (own timer, skipping empty tables); phase 2 (outside dump, restore drill) |  |
| background-work-7 | medium | covered | Item 0.5 (last_run_at); phase 3 (ops.sweeps, sweep_runs) |  |
| background-work-8 | medium | not doing, with reason | Decision 4 rejected; section 10 (work a person waits on stays on the web host) | Owner rule and platform decision; section 11 item 15 measures how often soon() is cut |
| background-work-9 | medium | covered | Phase 3 (per-firm loops as set queries) |  |
| background-work-10 | medium | covered | Phase 5; owner row 14 |  |
| background-work-13 | medium | covered | Phase 3 (lanes of the worker; only changed containers recreated) |  |
| frontend-weight-1 | high | PARTIAL | Decision 5; section 9 item 9; owner row 6; item 0.6 (the capture only) | The removal of the overlay and the mount gate is promised but no phase item or day carries it: item 0.6 only sends the capture, phase 6 lists seven other items |
| frontend-weight-2 | high | covered | Decision 5; phase 6 (catalog pick per route group) |  |
| frontend-weight-3 | high | covered | Section 9 item 2; phase 6 (icons out) | Registry-to-map decided from the analyzer |
| frontend-weight-4 | high | not doing, with reason | Decision 5; section 10 (no wholesale conversion) | 164 of 174 MUI component files are client code |
| frontend-weight-5 | high | covered | Decision 5; phase 6 (three root layouts, static site) |  |
| frontend-weight-6 | medium | not doing, with reason | Decision 5; section 10 (replacing MUI) | No zero-runtime engine; belongs with the official identity |
| frontend-weight-7 | medium | covered | Phase 6 (dialogs and panels on first open) |  |
| frontend-weight-8 | medium | covered | Phase 6 (dialogs and panels on first open); owner row 18 for tabs |  |
| frontend-weight-9 | medium | covered | Section 9 item 3; phase 6 (dead CSS out) | The button.css colour matrix is not named |
| frontend-weight-12 | medium | covered | Decision 5; phase 6; owner row 18 |  |
| frontend-weight-14 | medium | covered | Item 0b.1 (analyzer artifact); section 5 front end (ratchet) | The stale next.config comment and optimizePackageImports are not named |
| code-organization-1 | high | not doing, with reason | Section 10 (a generated type of all 2,057 functions) | Refused until the type check is measured and split; no later phase picks it up |
| code-organization-2 | high | not doing, with reason | Decision 3; section 10 |  |
| code-organization-3 | high | not doing, with reason | Decision 11 (frozen list of 421 files); section 10 |  |
| code-organization-4 | medium | not doing, with reason | Decision 11 (one action wrapper for new actions) | Existing 625 actions unchanged |
| code-organization-5 | medium | covered | Item 0.10; decision 11 (limits declared once) |  |
| code-organization-7 | medium | not doing, with reason | Section 10 (one source for every enum list) | The three SQL label maps whose words already differ are not named |
| code-organization-8 | medium | not doing, with reason | Section 10 |  |
| code-organization-9 | medium | not doing, with reason | Decision 11 (frozen list of 10 files); item 0.10 (airlines) |  |
| code-organization-10 | medium | not doing, with reason | Section 10 (agent split when M7 next opens it; 47 views) |  |
| code-organization-11 | medium | not doing, with reason | Decision 11 (one useAction hook for new views) |  |
| residue-1 | high | covered | Section 2 (not garbage) |  |
| residue-2 | medium | covered | Phase 1; phase 5 (stored entitlements); owner row 19 |  |
| residue-3 | medium | covered | Decision 8; phase 1 item; phase 3 | See background-work-3: the phase 1 step is by module ownership, and the finding is about empty tables and a release flag |
| residue-4 | medium | covered | Section 9 item 6 and the Not removals line |  |
| residue-5 | medium | covered | Decision 7; On the owner date (1 day) |  |
| residue-6 | medium | covered | Section 9 item 2; phase 6 |  |
| residue-8 | medium | covered | Section 9 item 11; told, not asked (section 8) |  |
| residue-14 | medium | covered | Phase 8 (register of temporary things) | The wrong stash index in CLAUDE.md and the five old branches are not named |
| migrations-and-tests-1 | high | covered | Decision 6; item 0.4; phase 8 (squash only if safe) |  |
| migrations-and-tests-2 | high | covered | Phase 0b (items 0b.1 to 0b.3) |  |
| migrations-and-tests-3 | medium | covered | Item 0b.1; section 9 item 8 |  |
| migrations-and-tests-4 | medium | not doing, with reason | Section 10 (generated type; enum source) |  |
| migrations-and-tests-5 | medium | covered | Decision 10 rule 2; item 0b.3; phase 8 | By domain and a shared fixture for new files only |
| migrations-and-tests-6 | high | covered | Item 0.3 (the runner refuses --test on production project); section 9 item 8 |  |
| migrations-and-tests-7 | high | covered | Item 0.3; section 5 one pipeline; decision 10 rule 3 |  |
| migrations-and-tests-8 | medium | refuted | Section 9 Not removals line | Refuted by the skeptic; needs no answer |
| migrations-and-tests-13 | medium | covered | Item 0b.5; section 5 real seams and timed walk |  |
| migrations-and-tests-14 | medium | covered | Section 5 (releases add first, remove later); section 9 Not removals |  |
| infra-topology-1 | high | not doing, with reason | Decision 1 | supabase-js to PostgREST kept; the count of requests is the cost |
| infra-topology-2 | high | covered | Decision 7; item 0.1; phase 2 |  |
| infra-topology-3 | high | covered | Item 0.1 (one dump outside); phase 2; owner row 9 |  |
| infra-topology-4 | high | covered | Item 0.5 |  |
| infra-topology-5 | medium | covered | Phase 3; section 5 topology (a key file per container) |  |
| infra-topology-6 | medium | covered | Decision 7; On the owner date |  |
| infra-topology-8 | medium | PARTIAL | Section 5 secrets; one pipeline; owner row 3 | Secret names compared and Vercel Pro answer two parts. Missing: the receive script installed by hand on the VPS and the single commit author the Hobby plan forced |
| infra-topology-9 | high | covered | Decision 7; section 2 (not CPU); section 7 closing note |  |
| infra-topology-10 | medium | covered | Item 0.3 |  |
| infra-topology-11 | medium | covered | Owner row 16; phase 3; On the owner date |  |
| infra-topology-12 | medium | covered | Section 5 capacity table; owner row 12 |  |
| ai-layer-1 | high | covered | Decision 4; phase 3 |  |
| ai-layer-2 | medium | covered | Section 5 AI; phase 3 (the AI content key) |  |
| ai-layer-3 | medium | covered | Section 5 AI; phase 7 |  |
| ai-layer-4 | medium | PARTIAL | Section 5 AI; phase 7 (one call per document or publication) | Missing: the conversation, where one inbound message runs route, intake and conversation tasks in a row and the funnel sweep reads the same 30 messages again |
| ai-layer-5 | high | covered | Phase 7 (streaming at the 12 call sites) |  |
| ai-layer-6 | medium | PARTIAL | Decision 2 (the poll becomes a mark read); section 10; section 11 item 15 | The polling half is answered. The draft inside a serverless request is only measured, and a cut worker leaving the run running for up to 30 minutes is not answered |
| ai-layer-7 | medium | covered | Section 5 AI (finish_ai_run in one transaction, 3 round trips); phase 3 | The turn path is said to be unchanged (capacity table) |
| ai-layer-9 | medium | covered | Section 5 AI (allowance per tier); phase 7; owner row 11 |  |
| ai-layer-10 | medium | covered | Section 5 AI (30 days, erasure reaching every run); owner row 11 |  |
| ai-layer-13 | medium | covered | Section 5 AI; phase 7 (provider-key check); owner row 11 |  |
| ux-data-flow-1 | high | covered | Decision 2; phase 4 |  |
| ux-data-flow-2 | high | covered | Decision 2 (the action answers with marks); phase 4 |  |
| ux-data-flow-3 | high | covered | Decision 2; item 0.6 (in-flight guard); phase 4 (98 reads off server actions) |  |
| ux-data-flow-4 | high | covered | Phase 4 (case, failed-read test per part); owner row 18 |  |
| ux-data-flow-5 | high | covered | Item 0.6 (after the canvas); phase 4 (client_link_view with section flags) |  |
| ux-data-flow-6 | high | covered | Item 0.6; section 5 liveness |  |
| ux-data-flow-7 | high | covered | Item 0.6; section 5 liveness; phase 4 |  |
| ux-data-flow-8 | medium | covered | Section 5 Database (client_links.last_opened_at as bookkeeping); phase 4 |  |
| ux-data-flow-9 | medium | covered | Phase 6 |  |
| ux-data-flow-10 | medium | PARTIAL | Decision 5; section 9 item 9; owner row 6 | As frontend-weight-1: no phase item carries the removal |
| ux-data-flow-11 | medium | covered | Phase 4 (the setup decided before the home reads) |  |
| ux-data-flow-12 | medium | covered | Phase 4 (the books by keyset pages) |  |
| ux-data-flow-13 | medium | not doing, with reason | Decision 2 (a small store, not a client cache); decision 5 (staleTimes 0); section 10 |  |
| security-and-invariants-1 | high | PARTIAL | Item 0.7; owner row 4; section 7 row | The SQL fence is answered. Missing: requireSuperadmin() in apps/web/src/lib/admin/session.ts reads only profiles.is_superadmin, and resetUserMfa (admin/escritorios/actions.ts:75-94) acts with the service role behind it, so the act the finding names stays open to an AAL1 operator |
| security-and-invariants-2 | high | covered | Item 0.9; phase 1 |  |
| security-and-invariants-3 | high | not doing, with reason | Section 10; decision 1 |  |
| security-and-invariants-4 | medium | not doing, with reason | Decision 1 (rule 5 stays to the letter) |  |
| security-and-invariants-5 | medium | covered | Decision 6; phase 5 last item |  |
| security-and-invariants-8 | medium | PARTIAL | Item 0.8; phase 3 (12 console sites, then the revoke) | Invented events are answered. Of the 37 after-the-fact call sites only the 12 browser components move into audited functions; the rest still write in a separate best-effort round trip |
| security-and-invariants-11 | high | covered | Section 3 (what would be the same); section 2 (not isolation) |  |

### The eight partial answers

| Finding | Impact | Missing part |
|---|---|---|
| security-and-invariants-1 | high | Item 0.7 fences `is_superadmin()` in SQL. `requireSuperadmin()` (apps/web/src/lib/admin/session.ts:20-29) reads only `profiles.is_superadmin` and asks no assurance level; behind it `resetUserMfa` (apps/web/src/app/(dashboard)/admin/escritorios/actions.ts:75-94) lists and deletes a person's factors with the service role; admin/backups/actions.ts and admin/leads/actions.ts also use the service client. The finding names exactly this act ("resetUserMfa is open to an operator with no factor enrolled"). The design never names `requireSuperadmin`, so section 7's "Operator writes that accept a session without the second factor: 0" does not hold for the service-role acts |
| frontend-weight-1 | high | The removal of the white overlay and of the mount gate is in decision 5, section 9 item 9 and owner row 6, but no phase item and no day carries it: item 0.6 only sends the capture, and phase 6's seven items do not list it |
| ux-data-flow-10 | medium | The same |
| security-and-invariants-8 | medium | The forged event is answered (0.8). Of the 37 TypeScript call sites that write the event after the fact in a separate round trip, only the 12 browser components of the operator console move into audited functions (phase 3); the others keep writing through `record_audit` in a second, best-effort call |
| db-functions-6 | medium | Section 10 refuses to unify SQL and TypeScript rules, with a reason. The concrete divergence the finding reports (minority written inline in 30 live SQL functions, with four treatments of a missing birth date) is neither fixed nor named |
| ai-layer-4 | medium | "One call per document or publication" answers two of the three cases. The conversation (route, intake and conversation tasks in a row for one inbound message; the funnel sweep reading the same 30 messages again) has no answer, neither a merge nor a refusal with a reason |
| ai-layer-6 | medium | The screen's polling is answered by the mark. The draft that runs up to 240 s inside a serverless request is only measured (section 11 item 15), and the run left "running" for up to 30 minutes after a cut worker is not answered (the lease of decision 4 is for new kinds in ops.jobs only) |
| infra-topology-8 | medium | Vercel Pro and the comparison of secret names answer two parts. The script installed by hand on the VPS (receber.sh) and the rule that every commit is authored as one account (a Hobby constraint Pro lifts) are not mentioned |

Notes on findings counted as covered:
- background-work-3 and residue-3: answered by decision 8, but (a) the number is the superseded one: the design says "6,544 s in 48 days, about 136 s a day [m background-work-3]" (sections 2 and 4); the verified final claim is 263,804 calls and 6,026 s (125 s a day), of which 145,469 calls and 4,223 s (88 s a day) are sweeps, the other 118,335 calls being the court-browser loop that item 0.5 already removes; (b) the phase 1 step ("a module's sweeps are asked only while some firm has that module") saves nothing on today's data: db/row_counts.json has firm_modules = 5 rows for 5 organizations and only one module can be contracted (CLAUDE.md), so the stop table's "(3.2%)" after phase 1 is not delivered before phase 3's empty-queue answer.
- code-organization-1: the generated types are refused "before the type check is measured and split"; no later phase picks them up, so the high finding ends as not doing.
- db-schema-4: the triggers stay with a reason, but the gap the finding names (a firm-data table with no org_id is not checked by pgTAP 0012) is not taken.

## 3. Section 9, item by item

Method: for each item the audit finding and the skeptic's note were read, then the repository was searched (git grep, the latest definition of each function across packages/db/migrations). I did not open apps/web/.env.example (rule 2), so the "stale names in .env.example" part of item 5 is unverified by me.

| Item | From | Verdict | What I saw |
|---|---|---|---|
| 1 Drizzle mirror | db-schema-13, code-organization-6, residue-9, migrations-and-tests-12 | safe with condition | No import of `@flyee/db`, `createDb` or drizzle outside packages/db (git grep). Conditions, all in the same commit: packages/db/package.json exports point at ./src/index.ts and ./src/schema/index.ts (lines 6-9) and must change; apps/web/package.json:35 and apps/web/next.config.mjs:37 (transpilePackages) name `@flyee/db`; root package.json:46 (`db:schema:pull`), scripts/db-embedded/pull-schema.mjs, packages/db/drizzle.config.ts, the tracked packages/db/drizzle.pull.tmp.config.js, packages/db/README.md:135-147; CLAUDE.md:110 and its Structure and "ORM: Drizzle" lines, which row 10 gives to the owner, so "no decision is needed" is not true for this item. No phase carries it |
| 2 686 icon files | residue-6, frontend-weight-13, frontend-weight-3 | safe with condition | Only 330 files (apps/web/src/icons/nexture with no stub) can go with nothing else changed. The other 356 are imported by apps/web/src/icons/icon-registry.tsx (433 import lines, 431 icons), which five runtime files import (primary-item.tsx, secondary-item.tsx, settings-menu.tsx, parceiro/partner-home.tsx, components/product/module-icon.tsx): they break the build until the registry is cut, which the same item leaves "decided from the analyzer". Also: apps/web/scripts/generate-icon-stubs.mjs reads the nexture folder and recreates stubs; .claude/rules/icons.md ("identical file names", "imports the whole set") changes with it |
| 3 Six dependencies, 522 + 1,190 CSS lines | residue-11, frontend-weight-10, frontend-weight-9 | safe with condition | @vidstack/react, react-dropzone, zod: no import (zod is only an optional peer of the Anthropic SDK; no `helpers/zod` import). @mui/x-date-pickers and dayjs are imported by four dead data-grid-date*.tsx files and components/product/picker-locale.ts, so they go only with item 4. @mui/x-tree-view: a type augmentation at apps/web/src/theme/mui-extend.ts:321-323 must go too. Same commit: apps/web/src/style/global.css:87,88,91,92 imports and scripts/check-mui-classes.mjs:34-36 (it runs in ci:verify). The numbers are not additive: the 1,190 lines include the 522 (out/frontend-weight.md:111 lists TreeView, the date pickers, vidstack and dropzone inside the 1,190). The skeptic: 962 lines have no JSX use; 1,190 only with slider.css, whose one use is the dead data-grid-slider.tsx; pagination.css holds live TablePagination rules and stays |
| 4 Unreachable files | code-organization-14, residue-12, frontend-weight-10 | safe with condition | 9 of 11 files of components/data-grid have 0 importers (data-table.tsx and data-grid-pagination.tsx are live). offer-preview.tsx has no importer. The chart files: apps/web/src/lib/chart-helper.ts:5 (live through use-highlighted-sparkline.tsx and chart-element-hoc.tsx) imports the type IDataset from components/charts/tooltip/custom-chart-tooltip-content.tsx, so the type moves first. No phase carries the item |
| 5 Previous product's leftovers | residue-13, infra-topology-13 | safe with condition | The condition stated (ten references to BILLING.md) is confirmed (10 code files, plus packages/billing/README.md) but incomplete: docs/SEO.md is named by the hook .claude/hooks/marketing-guard.mjs:68 and .claude/skills/marketing-page/SKILL.md:111 (canonical harness) and by sitemap.ts:10, site-json-ld.tsx:10, lib/seo.ts:60; docs/TRACKING.md by 6 source files (marketing-analytics.tsx:10, marketing-trackers.tsx:22, section.tsx:139, analytics.ts:18, site-events.ts:6, tracker-snippets.ts:3); docs/HOME-COPY.md by hero.tsx:222 and docs/DESIGN.md:28; docs/BILLING-AUDIT.md by lib/billing-maintenance.ts:5; docs/PLANO-IMPLEMENTACAO.md by .gitignore:63 and lib/public-content.ts:20. Nothing breaks at run time (comments), but a hook would point sessions at a file that is gone. .vercelignore's folder is absent on disk (confirmed); apps/web/.next-verify/_events.json and trace are tracked (confirmed). .env.example not opened |
| 6 Database objects | residue-4, db-functions-14, db-schema-10, db-schema-11, db-functions-5, ai-layer-14 | safe with condition; not safe as written for the grants | notice_optins: no live function reads or writes it (all six functions of 0038 that did were redefined by 0088); pgTAP 0003 (4 lines) and 0041 (5 lines) name it; 0088:38 says the old agreements "stay on record", so drop only after confirming 0 rows on the hosted database (0 in db/row_counts.json). Functions: none of the 22 candidates is called by a latest definition, a policy or non-test code, except pairs that go together (one_lead_followup calls lead_followups_owed, 0207:190; notice_optin_wording@0055 calls phone_formatted; firm_content_art calls content_art_json). firm_content_art and content_art_json are in 0387 of 2026-12-07, the Artes work another session has uncommitted edits on right now: ask that session first. 19 of the 22 candidates I searched are called in pgTAP files, which must be edited with the drop. Grants: the skeptic of db-functions-5 says about 34, not 36: firm_case_journey is called by firm_pulse, which is `security invoker` (0388:10-20, confirmed), so revoking it breaks the home's pulse for every member; jsonb_merge is the sfunc of an aggregate (0004:468). Indexes: the two duplicates and the prefixes exist as described (0047:193, 0354:123, 0000:142, 0017:119, 0022:298). The whole item contradicts decision 10 rule 1 ("no revoke, no drop" until the move) and "nothing is dropped before two weeks unused and a dump" |
| 7 Kit's bot and app templates | code-organization-13, residue-5 | safe with condition | No importer in ONE. But packages/atendimento/kit.json lists a hash for each file of base/bot and modelos/next (the kit's own manifest), and packages/atendimento/modelos/implantacao/compose.yml:80-81 builds the `robo` service from ../../base/bot; pilha-one.sh:76 runs `docker compose config` over that file and keeps the service off through a profile (compose.one.yml:8-9). Remove them with the manifest and the compose entry changed, or with the Chatwoot stack on the owner's date. Whether `docker compose config` accepts a missing build context was not run: unverifiable here |
| 8 Work with no product effect | request-fanout-7, request-fanout-9, request-fanout-3, migrations-and-tests-6, -3, -9, -11, infra-topology-9 | safe with condition | org_entitlements: `context.entitlements` has one server reader, settings/team/load-team.ts:318 (confirmed); it must read for itself. Shell's repeated reads: the viewer prop must be widened (skeptic of request-fanout-9: only four of the eight repeat what the server holds). pgTAP on production: package.json:40,43 (`db:gate:remote`, `test:db:remote`); a Safety line of CLAUDE.md names both, and until staging exists it is the only hosted check. ESLint: `project: "./tsconfig.json"` at apps/web/eslint.config.ts:38 and no type-aware rule among the enabled ones (confirmed by reading the rule list). CI: ci.yml:76 and :78 each start run.mjs (confirmed). Clusters: 53 folders under .cache/db-embedded (data plus 52), 43 hold a postmaster.pid and 2 postgres processes were running when I looked: delete only those no session holds. Realtime: no `.channel(`, `postgres_changes` or publication in apps/web/src, packages or migrations (confirmed); turning it off is documented (platform-facts-supabase section 6) |
| 9 Mount gate, overlay, Inngest | frontend-weight-1, ux-data-flow-10, residue-10, background-work-11, infra-topology-7 | safe with condition (as stated) | Overlay: apps/web/src/app/layout.tsx:130-141, public/initial-loader.js and .css; the skeptic found no owner decision for it and says whether the shell flashes needs a visual check, which the capture is. Inngest: the only non-test importer of `@flyee/jobs` is app/api/inngest/route.ts, whose own comment says the route stays so the deploy's sync tells the runner it has nothing to call: the owner's deletion of the app must come first (row 13). 30 test files mock the package; apps/web/package.json:45, next.config.mjs:41, packages/backup/package.json:16, middleware's public list and deploy.yml's sync step go with it; CLAUDE.md's lines on packages/jobs and "The deploy still syncs Inngest" change and are not in row 10. No phase carries the overlay's removal |
| 10 `backups` archives and firm-files-copy | background-work-6, background-work-12, infra-topology-3 | safe with condition; not safe as listed | The item lists "its two tables and sweep" and leaves out the trigger: `files_queue_copy_removal` fires before delete on public.files and inserts into file_copy_removals (0205:55, body redefined in 0206:14). Dropping the tables without dropping that trigger first makes every deletion of a file's record fail (discarding a file, erasing a person). Four more functions go with it (files_to_copy, record_file_copy, file_copy_removals_due, finish_file_copy_removal) and the registry entry (lib/jobs/registry.ts:24). `backups`: /admin/backups signs links to those archives (admin/backups/actions.ts:44), an operator console CLAUDE.md lists; the approved plan keeps a logical backup (docs/ONE-PLANO-DESENVOLVIMENTO.md:62 and :535) and the skeptic of background-work-6 says "not a removal candidate". The design does not say what the console, `backup_runs`, packages/backup and `test:backup` become. Phase 3 asks the owner's yes for this; section 9 says no decision is needed |
| 11 Old test chat | residue-8 | safe with condition; not safe as listed | Confirmed: 12 functions, 5 round-trip files that call start_test_chat (agent.db.test.ts, test-chat.db.test.ts, agency.db.test.ts, watch.db.test.ts, passengers.db.test.ts). Missing from the conditions: (a) `test_chats` is read or written by the latest definition of four live functions outside the twelve: register_wa_number (0251, connecting a firm's real number ends the test chat: a core flow), test_court_org (0220, the test court, which stays), pax_follow_trip (0074), firm_follow_trip (0170); they must be redefined before the table goes. (b) `app/t/[token]` is not only the test chat: page.tsx:53 renders the test firm's tools (test-firm-tools.tsx) and app/t/[token]/tribunal is the test court's page; both stay by the same item's last sentence. (c) Non-test importers of lib/test-chat outside it: components/cases/person-fields.tsx, lib/whatsapp/connections.ts, connections-read.ts and media.ts. (d) packages/backup/src/tables.ts:19 names test_chats. test_chats holds 1 row |
| Not removals | residue-4, db-functions-14, migrations-and-tests-14, db-schema-10, migrations-and-tests-8 | safe (nothing is removed) | The counts differ between auditors: "at least 256 are called" is residue-4's 280 minus 24; db-functions-14's final claim gives 253 called and 27 with no caller; migrations-and-tests-14 gives 261. The 132 empty tables and the refuted hook finding are stated correctly |

Items of section 9 with no phase item and no days in section 6: 1 (Drizzle), 4 (unreachable files), 5 (docs and config), 6 (database objects), 7 (kit templates), the 52 clusters of item 8, the overlay of item 9, the retirement of item 10 (phase 3 names only the owner's yes), 11 (told, not asked).

## 4. Contradictions and sums that do not hold

Inside the document:

1. Idle day with the optional wake. Section 5 Background: "288 beats of one call; 17,280 cheap asks (the worker and the browser every 10 s), or 2,880 with the optional wake; about 360 requests of the hourly net ...; about 900 of the capture that reads the DJEN; about 800 of scheduled runs. So about 20,000 requests a day, 17,280 of them one index read, or under 3,000 with the wake". With the wake the same parts sum to 288 + 2,880 + 360 + 900 + 800 = 5,228, not under 3,000. Repeated in phase 3's exit ("under 3,000 with the optional wake") and section 7.
2. Removals against the expand-only rule. Section 9: "Removals that are safe now ... 6. In the database: `notice_optins`; about 21 unreached functions ...; 2 duplicate indexes and 6 ...; about 36 needless grants." Decision 10: "(1) Until the move, a migration applied by hand to the shared database is expand-only: no changed signature or return shape, no revoke, no drop". Also section 5: "nothing is dropped before two weeks unused and a dump."
3. Which phases change CLAUDE.md. Row 10, Blocks: "Phases 0b, 2, 3, 7". But "Every change to the database is a new migration file" changes in phase 0 ("Function bodies as files start in phase 0 (item 0.4)"), and "beside the deploy, which does not wait for it" changes in item 0.3 ("one workflow in which the deploy needs both CI jobs"). Phase 0 says "Owner: row 1 to 7 of section 8" and phase 0b says "Owner: nothing".
4. The vault in the outside copy. Section 5: "A nightly `pg_dump` ... with the `auth` schema, without the vault". Row 9, recommendation: "sealed rows in, so a restore does not ask every firm to reconnect".
5. Who decides the backup's retirement. Section 9: "No product behaviour changes and no decision is needed, except where said" and item 10 says no decision. Phase 3: "Owner: the yes to retire the in-project backup after the drill." Section 8 has no row for that yes, and phase 3's item list has no item for the retirement.
6. The overlay. Decision 5: "the white overlay and the mount gate go (after the owner sees a capture)"; row 6 blocks "the overlay's removal"; item 0.6: "The capture of the screen without the overlay goes to the owner". No phase item removes it; phase 6 only says "the first paint is content".
7. Inngest in phase 3. Items: "Inngest out (0.5)". Phase 3: "Owner: the yes to retire the in-project backup after the drill" names no row 13 ("Delete the app at Inngest ... Blocks: Removing the package, the route, the deploy step and 30 test mocks").
8. "Nothing reaches production unchecked." Stop table, after phase 0: "nothing reaches production unchecked". Decision 10: "Until the move, a migration applied by hand to the shared database ..." and phase 2's exit: "a migration reached production only through the pipeline". Migrations reach production's database by hand until phase 2.
9. CI money, three ranges. Section 1 and section 5 total: "US$30 to 45 of CI minutes"; topology table: "US$32 to 46 at 150 to 200 pushes"; section 7 and row 17: "CI (15 to 45)" and "US$15 to 45 a month".
10. Files that call the database. Decision 1: "1,967 call sites in 415 files would have to move"; decision 11: "today's 421 files as a frozen list".
11. Function count. Section 5: "About 18 new functions (...)" and "functions 2,057 to about 2,060". The same document also creates seven `*_hash` copies, `superadmin_flag()`, a housekeeping function for each claim of the second class ("About 22 of the 52 claims have this shape") and the probes, and drops about 21: about 2,085, not 2,060.
12. The rebuild's price. Section 3: "authoring 30; verification ... about 64; the transform and two rehearsals ... 8 to 10; and phase 0 of the path ... 12 to 15. **About 110 to 130 days.**" The parts sum to 114 to 119.
13. Dates. Section 6: "**Only phases 0 and 0b are committed as dated**" and, under their table, "The order is the contract, not the dates."
14. Next 16. Heading: "**Next 16 (not estimated; 4 to 8 days [a], in January, its own session).**" It is estimated and not estimated in one line; "Every phase taken: about 130 to 170 days" holds only if it is counted and the rewrite of the client's link (8 to 12 more) is not: the phase sums are 124 to 163 without both, 129 to 172 with Next 16, 137 to 184 with both.
15. Draft volumes. Capacity table: "per firm and working day: 25 drafts" (about 550 a month); AI line: "A firm that drafts 500 pieces a month with one revision each" (1,000 model calls).
16. Phase 3's days. Its items sum to 23.0 days, the top of "18 to 23 days"; phase 4's sum to 32.5 of "27 to 33". The ranges' low ends are not supported by the item lists (phases 0, 0b, 1, 2, 6, 7, 8 sum inside their ranges; cumulative figures 33 to 42, 42 to 53, 60 to 76, 87 to 109 are right).

Against the audit or the repository:

17. The loops' wait. Decision 4: "the three VPS loops ask one cheap read, `worker_wants()`, every 10 s in place of their claim, so the wait a person feels stays at 10 s." apps/web/clock/conversor.ts:16 and apps/web/clock/artes.ts:27 are `IDLE_MS = 5_000`; only the browser's worker (apps/web/src/lib/court-browser/worker.ts:49) is 10 s. For the letterhead and the art the wait doubles.
18. Phase 1's 3.2%. Stop table: "a module's sweeps only for firms that have it (3.2%)". firm_modules holds 5 rows for 5 organizations (db/row_counts.json), so "while some firm has that module" is true today and the sweeps keep running.
19. Features ahead of use. "6,544 s in 48 days, about 136 s a day [m background-work-3]": the verified claim is 6,026 s (125 s a day), 4,223 s of it sweeps (88 s a day).
20. Dead CSS. Section 2: "only 522 lines of dead dependencies' CSS and about 1,190 lines of override CSS ... reach the browser" and section 9 item 3 repeat them as two amounts; the 522 are inside the 1,190.

Smaller: row 19 calls coupons an inherited stack; CLAUDE.md lists coupons as part of ONE's own billing (packages/billing) and residue-2's final claim says "coupons and the add-on are ONE's own" (residue-4 says the opposite: the audit itself disagrees). "On the owner's date (... 1 day)": renaming chatwoot_rooms and its members table means redefining the 15 live functions that name them (firm_inbox_pulse@0352, post_room_message@0329, firm_team_rooms@0329 among them) besides removing the sync code; the day looks short.

## 5. The owner's rules

Read: CLAUDE.md (Safety, Product decisions, Engineering rules, Platform decisions) and .claude/rules (app-ux.md by search, design-tokens.md, icons.md, marketing.md, web-boundaries.md). No item of the design breaks a Safety rule or a product decision without asking; the points below are words the path changes that row 10 does not list, or acts the design takes without a row in section 8.

Row 10 is not complete. Missing:
1. Rule 6 and "Jobs: one clock on ONE's server": section 5's alerts add "A scheduled route on Vercel Pro, every ten minutes", a second scheduler outside the one clock and outside the registry of sweeps. Row 10 lists only `ops.jobs` and the optional wake.
2. "`packages/backup` (the logical backup, never copying the vault: `src/tables.ts`)" and the plan's "backup lógico ... sem o cofre" (docs/ONE-PLANO-DESENVOLVIMENTO.md:535): the in-project backup is retired and row 9 recommends sealed vault rows in the outside dump. Row 9 asks the owner, but the words are not in row 10, and the custody rule ("ended at once by the lawyer") meets 30 nights of copies of sealed rows: say so in row 9.
3. Inngest: "`packages/jobs` — the Inngest client (id `one`) and its `serve`" and "The deploy still syncs Inngest" (phase 3, row 13).
4. Drizzle beyond "ORM: Drizzle": the Commands line "`npm run db:schema:pull` — regenerate the Drizzle mirror" and the Structure line "a Drizzle mirror".
5. Vercel Hobby: "on the Hobby plan Vercel builds only a commit whose author is the team's owner" and the reason given for the clock's move; row 3 changes the plan.
6. The CI paragraph beyond "beside the deploy": "runs two jobs" (the type check becomes its own job, item 0b.2) and `test:db:remote` / `db:gate:remote` in Safety already change in phase 0 (item 0.3 refuses `--test` on production's project), not in phase 2.
7. `clock_beat`: "each beat marks `clock_beat`" after its round today; item 0.5 writes it when a beat starts and makes the fallback silent when the mark cannot be read. A platform line, small.
8. Rule 5's "explicit grants in every migration" once a function's body, with its revoke and grant lines, lives in a repeatable file.
9. Rules files, which row 10 does not cover at all: .claude/rules/app-ux.md line 21 ("the pulse ... is read before the page's rows and covers every table the screen shows (`case_pulse`, 0298)") against marks and "rows and revision from one snapshot"; .claude/rules/icons.md ("imports the whole set", "identical file names") against section 9 item 2; .claude/hooks/marketing-guard.mjs:68 and the marketing-page skill against the removal of docs/SEO.md.

Acts with no row in section 8:
10. The operator's TypeScript gate (see the first partial): not a broken rule, an unclosed door the design counts as closed.
11. Item 0.5 slows two things a person feels with no line in "People notice": the attendance pulse to 10 s while no conversation is open, and the letterhead and art loops from 5 s to 10 s.
12. Section 9 item 6 drops and revokes in production's database "now", against the design's own working rule; if the owner is told the removals need no decision, that rule has to give way first.
13. The static public site (phase 6) has to keep "prices and limits read from data" and "content that could not be read is never shown as an empty list" (.claude/rules/marketing.md); the design gives the logged area's reference cache a tag the operator's write clears but says nothing for the static pages. Not a breach as written; unanswered.

Checked and consistent with the rules: rule 3 (the bucket behind an adapter with a fake and a contract test; not Cloudflare), rule 5 (every new function takes the firm but `my_viewer()`, said and reasoned; `ops` tables with RLS and no policy), rule 7 (the timed walk on staging with an invented person, no tracker; erasure replayed on restore; a log line with no personal data), rules 9, 10 and 16 (palette, logo, type untouched; no paid component), the owner's canvas before a cross-screen visual change (row 6, row 18), the module only where chosen (composed reads take the module), work a person waits on stays on the web host, the test firm, test court and fakes stay.

## 6. What I could not check

- apps/web/.env.example (not opened, rule 2).
- Whether `docker compose config` tolerates a removed build context (item 7).
- Which firms and module keys the 5 rows of firm_modules hold (not in the facts files; CLAUDE.md says only the passenger module can be contracted).
- The 36 grants one by one: I checked the two the skeptic names; the list itself is REVIEW/code/exposed-not-called-from-code.json.
- The design's "16,841 questions a day" (section 5 Background): I found no derivation; today's mean is 581,997 / 48.04 = 12,115 sweep polls a day.
