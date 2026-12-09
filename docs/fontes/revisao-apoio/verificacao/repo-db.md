# repo-db: the design's claims about the database side, checked on 2026-12-08

Method: every count below was taken in this session from `C:/AppsProjects/one/packages/db/migrations` (378 files, 0000 to 0399; 190,269 lines) by parsing every `create [or replace] function` and keeping the LAST definition of each name (2,706 definitions, 2,051 names, 2 dropped and never recreated), from `packages/db/tests` (366 files), from the app code with read-only `git grep`, and from the measured catalog in REVIEW/db/*.json (taken at 0397). The work tree had 4 modified files, all under `apps/web/src/components/product` and `lib/content-art`: none touches what is judged here. Nothing was run against a database.

## Verdicts

### D1. 191 files hold the service-role check; claim_wa_outbox raises without it: CONFIRMED, with a limit
- `auth.role() is distinct from 'service_role'` appears in 191 migration files (196 files hold any `auth.role()`; 627 occurrences; 582 of them the exact `... then` refusal).
- By function: 426 function names hold the exact check in their latest body (451 any `auth.role()`), of about 1,320 backend-only names. So "the backend functions check before they act" is true of about a third; the rest are fenced by grants alone.
- `claim_wa_outbox`: one definition, 0019_whatsapp.sql:1234; the check is lines 1244 to 1246 (`raise exception 'not_authorized' using errcode = '42501'`).
- Three of the 52 claims have NO role check in their body and rest on the revoke/grant only: `claim_ai_health_alerts` (0255:155), `claim_deadline_lines_left` (0360:230, language sql), `claim_finance_categorization` (0128:157).

### D2. firm_today in 0316 with 9 places, case_pulse in 0352 with 3: latest migrations CONFIRMED, counts CORRECTED
- `firm_today`: 12 definitions, latest 0316_filing_screens_follow.sql:258. `now()` occurs 11 times on 9 lines (274, 305, 310, 373, 379, 387, 439 twice, 443, 451 twice). Line 274 is `today := (now() at time zone 'America/Sao_Paulo')::date`, not a comparison: 10 direct comparisons of a stored instant with `now()` in 8 subqueries (conversations_closing, sends_failed, djen_late twice, djen_incomplete, hearings_soon, hearings_unresolved, hearings_unwarned). `today` then feeds 5 more predicates (lines 331, 415, 421, 433, 458). Helpers it reaches that read the clock: wa_window_open, publication_owes_deadline, publication_owes_hearing, filing_package_lacks_contact, notice_recipients, case_party_is_minor, case_facts_reachable (7 functions, 9 more reads).
- `case_pulse`: 13 definitions, latest 0352_meetings_agenda_waits.sql:404. `now()` 3 times (538, 545, 548). Only 538 (`t.starts_at <= now()`) is inside the hashed stamp; 545 and 548 are in the `advance` object returned beside the stamp. Helpers reached that read the clock: publication_triage_states, conversation_person_data, wa_window_open, case_asks_contact.
- The home's hash is `firm_pulse` (0388:10, security invoker), not firm_today alone: it reaches 14 functions that read the clock, 33 reads (firm_today 11, firm_pending 6, firm_publication_acks 2, firm_team_waits 1, wa_team_owes 2, wa_open_waits 1, client_link_reach 1 and the helpers above). `ops.time_sources` has to be written from that closure.
- Other pulses, own `now()`: firm_inbox_pulse (0352:337) 4, filing_pulse (0316:47) 1 (+4 through helpers), firm_content_pulse (0389:256) 1, funnel_pulse (0356:549) 0, firm_site_pulse (0393:13) 0.

### D3. case_standing takes a list of cases (0364): CONFIRMED
- 6 definitions, latest 0364_general_first_cases.sql:1135: `(target_org uuid, target_module text default null, target_cases uuid[] default null) returns table (case_id, holder, why, step, step_since)`, language sql, stable, security definer; revoked from public, anon, authenticated (0364:1682). The list argument exists since 0111.
- Two limits the design does not state: (a) it only returns open cases (`c.status not in ('closed','declined')`, 0364:1161); (b) it reads the clock on 9 lines (1148, 1285, 1286, 1332, 1334, 1477, 1496, 1518, 1520) plus `kn.today` on 1170, 1171, 1466, 1512: a link turned late, a hearing passed, an advance gone stale, a deadline overdue at midnight change holder/why with no write. A `case_state` refreshed only when the mark is ahead of `computed_rev` goes stale with time; it needs the same time sources as the pulses.
- (c) With a list of cases it still runs firm-wide parts: `client_link_reach(target_org)` (1328) and CTEs filtered by firm only (1361, 1384, 1393, 1419).

### D4. "the ten functions answer per caller (0316, 0377, 0332)": CORRECTED, 4 of 10
The ten are the RPCs of `readPendingCenter` (apps/web/src/lib/firm/pending-actions.ts:45-78); their measured totals sum to 15,964.6 s, the design's 15,966 s.
| Function (latest) | Beyond membership, depends on the caller? |
|---|---|
| firm_today 0316:258 | YES: caller's firm_function from memberships (279-280) filters `approvals_mine` (288) |
| my_task_attention 0377:70 | YES: `t.owner_id = auth.uid()` (85-97) |
| firm_finance_attention 0332:443 | YES: null unless `finance_reads(target_org)` (454); returns `finance_level` (463); finance_level (0126:74) is 'none' on a support visit |
| firm_team_attention 0332:388 | YES: `reads_vacancy` (hiring manager or interviewer = auth.uid(), 0324:97) and `finance_level in ('operate','configure')` (423) |
| firm_pending 0053:17 | no: is_org_member only |
| firm_filing_attention 0269:208 | no (firm_function there is the lawyers', 249, 286) |
| firm_publication_acks 0104:428 | no |
| firm_outcome_attention 0130:549 | no |
| firm_djen_outage 0201:285 | no |
| firm_team_waits 0352:226 | no |
None takes or reads a module. For the six that answer the same to every member, the per-viewer cut is in TypeScript (`pendingGroups`, lib/firm/pending.ts, 791 lines: viewer.worksDeadlines at 451, 652, 720, and the viewer objects built in pending-actions.ts:86-104). So `for_user`/`for_function`/`finance_level` have a SQL source in four functions; `module_key` has none in these ten.

### D5. 52 claims; "about 22 have this shape": 52 CONFIRMED, 22 CORRECTED to 27 (28)
52 `claim_*` names in the migrations and in functions.json. Latest definitions read one by one.
Housekeeping besides the claim (27): claim_area_script_requests 0273:491 (after the claim), claim_case_advances 0055:733 (parks every candidate that is not due), claim_case_documents 0024:154, claim_case_drafts 0029:2657, claim_case_statements 0026:473, claim_content_art 0387:315, claim_deadline_counts 0354:501, claim_djen_captures 0028:428, claim_filing_packages 0027:360 (also deletes files), claim_filing_submissions 0267:96, claim_flight_checks 0030:220, claim_hearing_removals 0037:1249, claim_hearing_syncs 0037:1049, claim_letterhead_paper 0300:173, claim_package_signatures 0042:434, claim_pax_document_readings 0074:1268, claim_personality_requests 0272:224 (after the claim), claim_piece_fact_checks 0182:214 (inserts the checks owed), claim_piece_filings 0189:728, claim_proceeding_reads 0119:80, claim_publication_actions 0186:139, claim_publication_readings 0040:1295 (through settle_publication_readings, 0040:1215), claim_publication_triage 0028:1012, claim_signature_envelopes 0254:420, claim_template_imports 0079:536, claim_wa_media 0019:1330, claim_wa_outbox 0019:1234.
Borderline (28th): claim_newsletter_batch 0010:559 moves its send to 'sending' before claiming.
Claim only (20 polled): access_end_notices, access_endings, term_end_notices (0011), ai_health_alerts, conversation_turns 0050:86, court_login_check 0268:135 (records a use and an audit only when it claims), deadline_lines_left, djen_case_reads, filing_batch 0264:337, finance_categorization, finance_receipts, flight_alerts 0047:1037, money_statements, proceeding_history_reads, site_articles/diagnoses/domains/pages/publishes (0384), trip_watch 0172:145.
Not polled queues at all (called once with their subject): claim_billing_operation, claim_billing_webhook_event (0004), claim_document (0018:578), claim_extension_link (0263:756), and claim_newsletter_batch (needs a send). So 47 polled claims, not 52 queues.
What a dry run must know: empty answers differ (no rows; `'[]'::jsonb`; null; `{"claimed":[],"parked":n}`; `{"ok":false,...}`), and claim_case_advances writes (parks) exactly when it claims nothing.
claim_wa_outbox: confirmed word for word (update to failed/unconfirmed at 1248-1249, then the claim); with nothing queued it returns `[]`.

### D6. pgTAP 0012 filters on public: CONFIRMED
packages/db/tests/0012_grants_catalog_scan.test.sql: 11 filters `n.nspname = 'public'` (lines 19, 29, 51, 66, 113, 129, 205, 244, 257, 273, 298) and one `c.table_schema = 'public'` (234). No other schema is scanned.

### D7. discard_file with 18 definitions: CONFIRMED
18 `create or replace function public.discard_file(target_file uuid)`, from 0018:318 to the latest, 0387_content_arts.sql:620.

### D8. 231 support-visit triggers; about 22 functions rely on them alone: CONFIRMED (both reproduced)
- 227 static `create trigger ... execute function public.guard_impersonation_readonly()` plus a loop over 4 tables in 0320_tasks.sql:289-296 = 231 tables; none dropped. db/triggers.json: 231 of 472, on 231 tables.
- 362 non-trigger functions executable by anon or authenticated write one of those tables in their latest body; 340 reach `is_impersonated()` (167 directly, 173 through a function they call); 22 do not: 16 `client_link_*` (open, save_person, add_dependent, save_segment, remove_segment, reserve_upload, finish_upload, finish, reserve_signed, discard_upload, write_statement, reserve_statement, finish_statement, answer_chronology, assign_upload, complete_statement), pax_link_answer, pax_link_reserve_upload, vacancy_apply, admin_reopen_publication_triage (0028:1230), finish_finance_package_send (0166), set_extension_link_background (0317).

### D9. The operator fence: CONFIRMED, the count within one
- is_superadmin() 0000_init.sql:221 reads `profiles.is_superadmin` only. second_factor_required() latest 0069_partners.sql:260 starts with `select public.is_superadmin() or ...`. guard_superadmin_flag() 0000:361, trigger at 0000:547. is_impersonated() 0009:55. is_aal2() 0000:262, require_aal2() 0000:273.
- My parse: 43 exposed volatile functions call is_superadmin() in their latest body; 6 reach require_aal2/is_aal2 (admin_save_psc_provider, admin_set_flight_alerts_release, admin_set_firm_module, admin_release_market_theses, admin_set_test_firm, admin_set_firm_panel); 37 do not. The audit's skeptic counted 36 of 42 (one function apart: e.g. rollup_product_events accepts the service role or the operator).
- 12 tables with a `for all ... is_superadmin()` policy and insert/update/delete granted to authenticated: platform_settings, announcements, plans, modules, coupons, subscriptions, subscription_modules, invoices, help_categories, help_articles, blog_posts, blog_comments. 0 restrictive policies.
- Not in the design: 82 functions and 70 static policies call is_superadmin(); among the functions, org_entitlements, firm_has_module, firm_team, partner_team and guard_organization_delete. All of them change behaviour for an operator at AAL1 when is_superadmin() starts requiring AAL2; the design names only second_factor_required, guard_superadmin_flag and the gate as needing the flag-only answer.

### D10. cases.module default: CONFIRMED (the file is 0068_modules.sql), with a consequence
- 0068_modules.sql:213 `add column module text not null default 'direito-do-passageiro'`; 0274_area_cases.sql:169 `alter column module drop not null`; no `drop default` on it anywhere.
- Three live functions insert into cases WITHOUT naming module and so depend on that default: create_case (0292:94; the insert names org_id, seq, incident, airline_iata, flight_date, origin, summary, created_by), one_open_case_from_alert (0172:468), one_open_case_from_intake (0234:22). With the default dropped their rows get a null module and fail `cases_module_or_area_check` (0364:45). The fix must redefine the three in the same migration.

### D11. 0000_init lines 40 to 47; 1,325 backend-only functions: CONFIRMED
- Lines 40 to 43 are the four revokes (tables, sequences, functions from anon and authenticated; execute on functions from public); 45 to 47 grant to service_role; all `for role postgres in schema public`.
- functions.json: 1,325 of 2,057 are executable by neither anon nor authenticated (732 by authenticated, 46 by anon). 180 of the 1,325 return trigger and cannot be called through the API anyway. From the migrations' own grants by name: 1,320 of 2,049.

### D12. 75 tables without org_id, about 238 with: CORRECTED to 76 and 236
312 `create table` in the migrations, 0 dropped; 236 have an `org_id` column, 76 do not (77 of 313 with `schema_migrations`, which the migration runner creates). profiles (0000:81), organizations (0000:104) and notifications (0002:72) are among the 76. Full list in the run output; it also holds oab_registrations, lawyer_cpfs, one_messages, partner_members, partner_api_keys, pax_trip_legs, pax_trip_travelers, pax_reading_days, push_subscriptions, file_copies, file_copy_removals, access_events, impersonation_sessions (target_org_id) and the reference tables.

### D13. profiles.avatar_url stores the project's host: CONFIRMED
Written in the browser by `apps/web/src/app/(dashboard)/settings/components/profile-card.tsx:72-82`: upload to the public bucket `avatars`, then `getPublicUrl(path)` and `profiles.update({ avatar_url: publicUrl })` (the only `getPublicUrl` in the code). Also by `handle_new_user` (0000:502-527), which copies `avatar_url` or `picture` from the sign-up metadata (an outside address). Column grant: 0000:462. The firm's site copies the image at build time (lib/site/facts.ts:90-94), so a built site does not carry the address.

### D14. 13 of 20 triggers on a status update of proceedings: CONFIRMED
20 triggers on proceedings (migrations and triggers.json). On `update ... set status`: proceedings_updated_at, guard_impersonation_proceedings, proceedings_close_filing_packages, proceedings_close_drafts, proceedings_tracking, proceedings_recount_deadlines, proceedings_wake_advance, proceedings_filed_marked, proceedings_case_to_court, proceedings_court_system, proceedings_comarca, proceedings_unit, proceedings_take_imported_deadlines = 13. Not: link_publications, unlink_publications, withdraw_drafts, mark_case_advance, system_changed, usage_events_proceedings, confirm_by_person.

### D15. 52 queues, 105 sweeps, 24 daily and hourly, 64 soon() sites: 105 and 24 CONFIRMED; 64 CORRECTED to 63; 52 are claims, 47 polled
- `when:` declarations outside tests: 105 in 61 files (45 every 5, 14 every 10, 13 every 15, 9 every 30, 7 hourly, 17 daily). 7 + 17 = 24. All 64 `*Sweeps` arrays reach `SWEEPS` (registry.ts:65-135, six through conversations/jobs.ts and modules/direito-do-passageiro/jobs.ts). `whileUsed: true`: 56.
- `soon(`: 58 call sites in 48 files (apps/web/src, tests apart, soon.ts apart; one of them inside `soonAi`); `soonAi(`: 5 more. 63 in all; 54 files only if the two files that define them are counted.

### D16. PostgreSQL 17 semantics: CONFIRMED in the official documentation
- One event: CREATE TRIGGER, parameter `event`: "Multiple events can be specified using OR, except when transition relations are requested." Also: only AFTER triggers on plain tables, not constraint triggers, no column list.
- Foreign-key actions: CREATE TRIGGER notes: "Row updates or deletions caused by foreign-key enforcement actions, such as ON UPDATE CASCADE or ON DELETE SET NULL, are treated as part of the SQL command that caused them ... Relevant triggers on the affected table will be fired" and "triggers that request transition relations will see all changes caused in their table by a single original SQL command as a single transition relation" (split into several only when an AFTER ROW trigger asks for transition relations). The repository has 481 `on delete cascade`, 492 `on delete set null`, 9 `on update cascade`.
- ON CONFLICT DO UPDATE: "it will fire both kinds of triggers as needed. The transition relations supplied to triggers are specific to their event type; thus an INSERT trigger will see only the inserted rows, while an UPDATE trigger will see only the updated rows." And (Overview of Trigger Behavior): "statement-level UPDATE triggers are executed when ON CONFLICT DO UPDATE is specified, regardless of whether or not any rows were affected by the UPDATE". 81 `do update set` in the migrations.
- TRUNCATE: its own event, statement level only; OLD TABLE is allowed only for UPDATE or DELETE triggers and NEW TABLE only for UPDATE or INSERT, so an insert/update/delete trigger does not fire on TRUNCATE and there is no transition table for it. The page has no single sentence saying so; it follows from those rules. No migration and no app code truncates a table.
- Also from the same pages, and bearing on the design: a statement trigger fires for a statement that changes zero rows (every idle claim's UPDATE on a table that bumps will fire one); CREATE TRIGGER takes SHARE ROW EXCLUSIVE, which conflicts with ROW EXCLUSIVE (writes) and SHARE UPDATE EXCLUSIVE (autovacuum), not with reads.
- No existing trigger uses transition tables (`referencing`: 0).

### D17. A definer function that reads auth.sessions: NONE EXISTS
- No function reads `auth.sessions`. The migrations only put a trigger on it (0001_audit.sql:542-545, `on_auth_session_created`, whose definer function reads NEW) and `access_events` holds 28 rows on the hosted database, so that trigger works there; a comment names it at 0009:28.
- 23 security definer functions read `auth.users` and/or `auth.mfa_factors` in their latest body: firm_team 0003:340 (users, mfa_factors; 7,382 measured calls), invite_to_firm 0003:418, my_firm_invitations 0003:633, accept_firm_invitation 0003:672, member_recipients 0011:170, admin_firms_overview 0012:130 (both), admin_firm_dossier 0012:345 (both), admin_people_without_firm 0072:600, admin_account_deletion_preview 0013:118, admin_delete_account 0013:195 (also `delete from auth.users`, 0013:290), admin_orphaned_account_storage 0013:334, hearing_to_sync 0037:1100, firm_invite_partner 0069:313, invite_to_partner 0069:393, my_partner_invitations 0069:564, accept_partner_invitation 0069:614, partner_team 0069:713 (both), agenda_digests_owed 0167:101, hearing_briefs_owed 0187:182, weekly_digests_owed 0200:277, firm_task_board 0320:1557, firm_task_load 0320:1682, team_people_follow_join 0322:252.
- So the platform lets a definer function owned by the migration role read auth.users and auth.mfa_factors; for auth.sessions the repository proves a trigger, not a SELECT. The design's "not verified" stands.

### D18. No table in a publication; nothing subscribes: CONFIRMED in the repository, NOT MEASURED on the host
- No migration or test names a publication (`supabase_realtime`, `alter publication`, `create publication`, `replica identity`: 0 hits). No code subscribes: 0 `.channel(`, 0 `postgres_changes`, 0 `removeChannel`. Local `supabase/config.toml:18-19` has realtime disabled.
- The design tags the claim [m]. No file in REVIEW reads `pg_publication_tables` or the replication slots of the hosted project (dump.mjs has no such query). A table can be added to the publication from the dashboard. `select * from pg_publication_tables` on the project settles it.

### D19. Section 9 item 6
- notice_optins has no writer: CONFIRMED. Its six functions of 0038 were redefined in 0088 without it; 0088:104 reads it once in the migration. pgTAP 0003 (lines 374, 1027, 1206, 1250) and 0041 name it and must be edited with the drop.
- record_ai_spend unreached: CONFIRMED. Defined 0014:111; called only by packages/db/tests/0019_ai_spend.test.sql.
- 2 duplicate indexes: CONFIRMED: deadline_import_rows_import_idx (0354:123) = the unique of 0354:107; tracked_legs_trip_idx (0047:193) = the unique of 0047:181.
- 6 that are a prefix of a unique one: NOT REPRODUCED. From db/indexes.json I find 4 plain, non-partial indexes whose columns are a strict prefix of a unique index of the same table: case_parties_case_idx, court_calendar_days_court_idx, memberships_org_idx, oab_registrations_user_idx. Three more are partial (djen_captures_stopped_idx, firm_areas_org_idx, help_articles_locale_idx) and are not redundant. The audit's final claim says 6 and names none.
- about 36 needless grants: the audit's final claim (db-functions-5) says about 36 of 731, and its own skeptic note says nearer 34: firm_case_journey is called by firm_pulse, which is security invoker (0388:13, seen), and jsonb_merge is the state function of the aggregate jsonb_merge_agg (0004:468-469, seen). Both must keep their grant.
- about 21 unreached functions: UNVERIFIABLE as a number. The audit's three final counts are 19 (migrations-and-tests-14), about 25 (residue-4) and 27 (db-functions-14, 25 of them called in pgTAP); 25 minus the four operator write paths gives 21. The design names no list.

### D20. Partitioned tables, tables without a primary key, code that disables triggers
- Partitioned tables: none (`partition by` appears only in window functions).
- Without a primary key: one, court_forum_areas (0309:119), a reference table with a unique expression index (0309:141).
- Disabling triggers: one migration, 0367_general_task_texts.sql:45-50 (`disable trigger prompt_versions_guard` around one update, then enabled). No app, clock, backup or script code does. In pgTAP: `session_replication_role = replica` in 4 files (0023, 0026, 0253, 0254) and `disable trigger <name>` in 5 (0030, 0035, 0048, 0049, 0109).
- No trigger with transition tables, no TRUNCATE trigger, no INSTEAD OF, no deferred constraint trigger exists today.

### D21. Role settings
- The migrations make NONE: no `alter role`, no `alter database`, no `statement_timeout`, `lock_timeout` or `idle_in_transaction_session_timeout`, no function-level `set` other than `search_path`. Only the migration runners set `statement_timeout = '120s'` on their own session (scripts/db-embedded/run.mjs:238, scripts/remote-db-gate.mjs:225).
- So every limit is the platform's: measured `authenticated` 8 s and `anon` 3 s (host-facts.md:19), global 45 s (db-facts.md). For the service key the only source is the vendor's documentation as read in platform-facts-supabase.md:148: service_role has none of its own and inherits authenticator's 8 s. That was not measured on this project (`select rolname, rolconfig from pg_roles` settles it).
- Consequence: `work_due()` asked through the Data API with the service key is one statement under about 8 s. About 105 first questions at today's mean of 38.6 ms are about 4 s; the design gives a timeout "per call" for the lanes but no limit or budget for this call.

## Others met while reading

- X1. "26% of migration text is superseded copies": CONFIRMED. 655 superseded function definitions, 49,314 of 190,269 lines (25.9%).
- X2. "one stale copy lost a branch in production (0380)": CONFIRMED by 0382_deadlines_brought_module_again.sql:4-12.
- X3. "The seven pulses": CONFIRMED: case_pulse, firm_pulse, firm_inbox_pulse, filing_pulse, funnel_pulse, firm_content_pulse, firm_site_pulse.
- X4. Phase 0 loops: `worker_wants()` "in place of their claim". Two of the three loop claims do housekeeping before claiming: claim_letterhead_paper (0300:173, fails a conversion stuck with its tries spent) and claim_content_art (0387:315, fails a stuck drawing and settles the piece). A cheap read that answers "nothing to claim" stops that housekeeping unless it counts those rows as wanted. Phase 0 comes before the classification of decision 4.
- X5. Dropping the default of cases.module breaks three functions (see D10).
- X6. case_standing reads the clock (see D3).
- X7. Queue families the design names: 30 `*_owed`, 27 `*_due`, 21 `reserve_*`, 6 `expire_*`, 8 `settle_*` (names in the migrations).
- X8. "the old test chat (12 functions)": CONFIRMED, 12 names contain `test_chat`.
- X9. "firm-files-copy with its two tables": CONFIRMED, file_copies and file_copy_removals (0205).
- X10. "rewriting 167 policies": source not found in the audit files. I count 164 policies naming `is_org_member(org_id)` (160 static + 4 from the loop of 0320), 166 with any `is_org_member(`; none is in the once-per-query form today.
- X11. "52 settings getters": the audit says about 52 to 55, 28 of them named `*_setting`; I count 28 names ending in `_setting`.
