# attack-marks · second red team on the version marks

Read on 2026-12-08. Repository read-only (HEAD 271778cd, four unrelated files modified in the tree, none of them read here).
Design read: decision 2, decision 3, section 5 "Database" and "Liveness", phase 1 (final-design.md lines 75-83, 138-148, 177, 237).

Method. The latest definition of every function was taken from the highest-numbered migration that defines it, by a
script that parsed all 378 migration files (312 tables parsed; the live catalog has 313, the extra one being
schema_migrations; 2,051 function names). The relations a pulse reads were followed through every function it calls
(a static scan by name: an upper bound where a name is shared, never a run). Counts of rows, triggers and indexes come
from REVIEW/db/*.json (the live catalog read this morning). PostgreSQL semantics are quoted from the version 17 manual.
The scripts and the 4 MB catalog they built were scratch and are not kept; every number below names its file and line.

Legend: CONFIRMED = seen in this session. CORRECTED = the design's number or claim differs from the evidence.
UNVERIFIABLE = says what would settle it.

---------------------------------------------------------------------------------------------------------------------

## Q1. What the seven pulses read

CONFIRMED: seven pulses, latest definitions:
- case_pulse(target_case)                      0352_meetings_agenda_waits.sql:404
- firm_inbox_pulse(target_org, target_conversation) 0352_meetings_agenda_waits.sql:337
- firm_pulse(target_org)                       0388_home_follows_content.sql:10
- filing_pulse(target_org)                     0316_filing_screens_follow.sql:47
- funnel_pulse(target_org, target_area)        0356_followups.sql:549
- firm_content_pulse(target_org)               0389_content_art_answers.sql:256
- firm_site_pulse(target_org)                  0393_site_pulse.sql:13

Relations read, directly and through the functions they call:

| pulse | relations | functions below it |
|---|---|---|
| case_pulse | 67 (56 named in its body) | 15 |
| firm_pulse | 51 (3 named in its body; the rest through firm_today, firm_pending, firm_case_journey, firm_publication_acks, firm_team_waits) | 51 |
| filing_pulse | 24 (5 in its body) | 21 |
| firm_inbox_pulse | 16 | 2 |
| funnel_pulse | 11 | 3 |
| firm_site_pulse | 8 | 1 |
| firm_content_pulse | 5 | 1 |

Union: 105 relations, all 105 ordinary tables (the one view of public, document_reuse_candidates, is not read; no
partitioned table exists).

No org_id (6): ai_tasks (pk slug), autonomy_decisions (pk key), court_screen_systems (pk key), courts (pk acronym),
platform_settings (pk key): platform-wide. oab_registrations (id, user_id): reaches a firm through
memberships.user_id, one step.

No case_id (58 = the 6 above + 52 with org_id). Of the 67 tables case_pulse reads, the ones with no case_id:
- one step by key: proceeding_parties, proceeding_lawyers (proceedings); publication_readings (publications);
  task_checklist_items, task_comments (tasks); case_draft_versions (case_drafts); filing_lookups (filing_submissions);
  filing_batches (backwards, filing_submissions.batch_id: one batch, many cases); people and notice_stops
  (backwards through case_parties.person_id: one person, many cases).
- three or four steps, through a function and not a key: wa_conversations (contact_wa_id -> wa_phone_variants() ->
  people.phone -> case_parties -> cases with status in intake/documents/signature: case_chat_data, 0283:180-216),
  wa_optouts (org_id, contact_wa_id -> the same path), wa_numbers (-> wa_conversations.number_id -> the same path).
- no path to one case at all: firm_autonomy (the whole firm: publication_triage_states -> firm_autonomy_mode,
  0104:521), autonomy_decisions, ai_tasks, platform_settings (case_advance_setting, 0352:414), courts,
  court_screen_systems, memberships.

Can a statement-level trigger find the firm and the case? Yes for every table with a path, at the price of the join
inside the trigger, with four conditions the design does not state:
1. A row whose parent went in the same command (a cascade) joins to nothing: the parent's own trigger must carry it.
2. The key itself is updated in the product: publications.case_id (0028:284, 289, 315, 758), tracked_trips.case_id
   (0048:916, 0071:391, 0074:1108), finance rows (0129:243, 0155:234). An update trigger must take old and new.
3. The path of wa_conversations, wa_optouts and wa_numbers is a copy of the body of case_chat_data, not a column:
   people_phone_idx (org_id, phone) exists, so it can be an index read, but it is SQL the declaration must hold.
4. A case's part must also watch a firm topic and the platform's revision for the seven tables with no case path.

---------------------------------------------------------------------------------------------------------------------

## Q2. Statement-level AFTER triggers with transition tables

PostgreSQL 17, CREATE TRIGGER: "Multiple events can be specified using OR, except when transition relations are
requested." (the design's three triggers per table: CONFIRMED). "an operation that modifies zero rows will still
result in the execution of any applicable FOR EACH STATEMENT triggers". "A column list cannot be specified when
requesting transition relations". "Row updates or deletions caused by foreign-key enforcement actions ... Relevant
triggers on the affected table will be fired". "Modifying a partitioned table ... fires statement-level triggers
attached to the explicitly named table, but not statement-level triggers for its partitions". TRUNCATE has its own
trigger event ("triggers may be defined to fire for TRUNCATE, though only FOR EACH STATEMENT").

Cost on the hot paths (nothing measured: no run was allowed; what the code says):
- A statement trigger fires once per STATEMENT, and the product writes row by row. 106 of the 2,051 latest function
  bodies hold an insert, update or delete inside a loop. commit_import_batch (0364_general_first_cases.sql:227; the
  loop is lines 254-346) opens each imported row with its own statements, 200 rows per call (import.rows_per_call),
  up to 20,000 rows a batch. claim_case_advances (0055_client_progress.sql:733) walks up to 200 candidates
  (case_advance.scan) and issues one UPDATE each, every beat. So "an import of 5,000 rows" is not 3 trigger firings:
  it is one firing per statement per row per table, and as many log rows, because "the distinct firms and cases of the
  statement" removes repeats inside one statement only.
- A claim that finds nothing still fires the update trigger (zero rows): one function call. 231 tables already pay
  one such call per write statement for the support fence (guard_impersonation_readonly, AFTER ... FOR EACH STATEMENT,
  0009_impersonation.sql:94; 231 triggers of type 28 in the live catalog), so this is a cost the product already
  accepts; it is unmeasured there too.
- Transition tables are kept in memory up to work_mem and then on disk; work_mem is 2,184 kB on this host
  (REVIEW/db/settings.json).
- Comparing old and new "without those columns" with no column list means turning both row images into a value at
  run time (to_jsonb(o) - keys): for case_drafts (62 columns, the piece's text) and publications (54 columns) that
  reads the long values back on every claim that touches the row. To measure with a real-size draft.
- One audit event: zero added cost only if audit_events is declared exempt (no pulse reads it). Rule 8 writes one per
  mutation, so declared as "bumps" it would move its topic on every write of the product.

What they miss, and whether the repository does it:
- TRUNCATE: no TRUNCATE in any migration, script, clock or app source (grep, 0 hits). HOLDS.
- Cascades: seen (quote above). HOLDS, with condition 1 of Q1.
- COPY: fires triggers; no COPY in the code. HOLDS.
- Partitions: none (no "partition by" DDL, no "partition of", no "inherits"). HOLDS today.
- Triggers disabled: 0367_general_task_texts.sql:45-50 disables one named trigger (prompt_versions_guard), never
  "all"; session_replication_role appears only in two pgTAP files (tests/0023_whatsapp.test.sql:725,
  tests/0026_signatures.test.sql:204). HOLDS.
- Outside public: firm_team reads auth.mfa_factors and auth.users (0003_firm_team.sql:372, 377); the declaration
  covers "every table of public". A deploy that redefines a function or changes a setting changes screens with no
  table write of a firm. Not covered.

---------------------------------------------------------------------------------------------------------------------

## Q3. Matching old and new rows

A transition table has no order and no row identity: the only match is a key. Live catalog: every table of public
has a primary key but court_forum_areas (0309_filing_path_and_forum.sql:119, a reference table).
Keys that can change: lawyer_filing_ways, primary key (org_id, user_id, system_key) with system_key
"references court_screen_systems (key) on update cascade" (0263_filing_ways.sql:246; filing_pulse reads this table);
court_payment_paths, primary key court "on update cascade" (0135_client_money.sql:33); and the natural keys the nine
"on update cascade" clauses exist for (courts.acronym, court_screen_systems.key), platform_settings.key, ai_tasks.slug.
None of these has a claim column today, so the defect is of the generator, not yet of a table: an inner join on the
key would call a re-keyed row unchanged.

What breaks the comparison today, on real tables:
- 37 of the 105 tables carry columns named like a claim (claimed_at, attempts, checked_at, retry_after, ...).
  On 14 of them an unconditional BEFORE UPDATE trigger rewrites updated_at on every update (set_updated_at,
  0000_init.sql:319): case_drafts, chatwoot_rooms, connections, deadlines, filing_batches, filing_lookups,
  flight_checks, hearings, people, piece_fact_checks, proceeding_tracking, publication_readings,
  signature_envelopes, wa_conversations. There the rows "without those columns" always differ, by updated_at.
- The three examples the design gives of columns that do not count are read by screens:
  - client_links.last_opened_at: drawn on the case (casos/[id]/components/client-link-card.tsx:218,
    client-asked.tsx:43-44, read in load-case.ts:303); case_pulse hashes the whole row (0352:442).
  - a parked case's checked_at: in case_pulse's stamp (0352:429) and in its answer (0352:550); case_standing reads
    it to say a case is due (0364_general_first_cases.sql:1509).
  - a worker's claim columns: deadlines.count_claimed_at and count_attempts decide the home's "deadlines_review"
    (firm_today 0316:426 -> deadline_review_reasons_of, 0034_deadlines.sql:1409: "target_count_claimed_at is null and
    target_count_attempts >= ..."); case_statements.work_claimed_at decides a state in case_standing (0364:1274-1276);
    case_pulse hashes claimed_at and attempts of filing_submissions, publication_actions and
    proceeding_history_reads on purpose (0352:482-497), and case_advances.claimed_at is "ONE is at work" (0352:545).

---------------------------------------------------------------------------------------------------------------------

## Q4. The log and the fold

Monotonic and complete: HOLDS, under three conditions.
- Read Committed: "a SELECT query ... sees a snapshot of the database as of the instant the query begins to run".
  counter + count(unfolded) in ONE statement is the number of mark rows committed before that snapshot, whichever
  side of a fold the snapshot falls. A transaction open for minutes adds its rows when it commits: nothing is missed,
  which a highest id would miss. CONFIRMED as reasoning.
- Condition 1: the fold counts what it deletes in the same statement (delete ... returning feeding the update). Two
  statements would delete rows committed between them without counting them.
- Condition 2: my_marks is STABLE or a single statement. "VOLATILE functions obtain a fresh snapshot at the start of
  each query they execute": a volatile my_marks that reads the counter, then the log, can answer a revision LOWER
  than the last one when a fold commits between the two, and with "above" as the test the next change is missed.
- Condition 3: two folds at once (worker and web host). Each row is counted once ("the second updater will ignore
  the row if the first updater deleted it"), so the sum is right, but the two take row locks on log rows and mark
  rows in no agreed order and can deadlock each other; one fold is cancelled, no write is lost, and the phase's exit
  "zero deadlocks in the worker's log for 7 days" fails.

What it costs when the fold has not run:
- my_marks counts the firm's unfolded rows on every poll. Rows written since the last vacuum are not all-visible, so
  an index-only scan "must" visit the heap ("no performance advantage is gained over a standard index scan").
- Five minutes at a busy firm: one row per statement. A firm's day at the design's own assumption (400 conversation
  turns) is thousands of rows, a few dozen per five minutes: cheap. An import is the exception: commit_import_batch
  writes row by row, so 5,000 cases leave tens of thousands of rows between two folds, counted again by every poll of
  every tab of that firm (the importer's own tab at 1.5 to 2 s).
- Nine hours: at today's volume (2,087 audit events in 48 days) trivial. At scale it is every statement of nine
  hours, counted per poll, and then deleted by one fold call.

What stops the log from growing: nothing but the alert.
- "A sweep each beat" is skipped when the beat's 200 s budget is spent (apps/web/src/lib/jobs/sweeps.ts:35-38,
  clock/main.ts:20), and the rare sweeps run before the frequent ones (schedule.ts:85-90): the fold is skipped on
  exactly the beats that overrun.
- The web host's fallback runs only while somebody uses ONE, once in five minutes per server, and only when the beat
  is older than 15 minutes (while-used.ts:26-40). Webhooks write with nobody on a screen.
- Through PostgREST the service role has 8 s per call (platform-facts-supabase.md:148). A fold of a long backlog in
  one statement that passes 8 s fails, and the next one has more to do.

---------------------------------------------------------------------------------------------------------------------

## Q5. Five writes, followed

(Direct writes read in the function bodies; the triggers they fire are counted from REVIEW/db/triggers.json.)

1. A message arrives: wa_ingest_inbound (0019_whatsapp.sql:701) updates wa_conversations (10 triggers), inserts
   wa_messages (8 triggers), may write wa_optouts, inserts audit_events. wa_conversations is read by FOUR pulses
   (case, inbox, home, funnel), wa_messages by two (inbox, home: firm_today "sends_failed", 0316:308-311). Moves:
   inbox, attention, the Funil, and the revision of the case whose people have that phone.
2. ONE finishes a draft: record_draft_work (0029_drafts.sql:3302) writes approvals, case_documents, case_drafts,
   case_draft_versions, case_draft_citations, audit_events, and through record_case_event case_events. case_drafts
   and case_documents are read by case, filing and home; approvals by home and inbox. Moves: the case, cases,
   attention, filing, inbox.
3. A deadline from a publication: record_publication_reading (0040:1410) updates publication_readings and calls
   propose_deadline (0034:515): deadlines, case_events, audit_events. Moves: the case, cases, attention.
4. A lawyer approves a piece: decide_approval (0016_ai_runs.sql:1037) updates approvals (13 triggers, one of which
   applies the draft). Moves: attention, inbox, the case, filing.
5. The worker marks a notice as sent: mark_wa_send (0019:1293) updates wa_messages. Nothing a person reads on the
   home changes (only failed sends of 24 h count), and it still moves inbox and attention.

Which makes every open tab re-read something heavy: 1, 2, 4 and 5 all move "attention", because firm_today reads
wa_messages, wa_conversations, approvals, case_drafts and case_documents; and the header, which is on every page,
re-reads when attention moves. So at a firm where messages flow all day every visible tab, on any page, recomputes
the attention functions once per 20 s window, which is the class the design counts as 22.7% of database time. Today
only a home tab pays that timer (firm_pulse); the other pages pay per navigation.

45 of the 105 tables are read by two or more pulses, so "its topic" (one per table) cannot be right: either a table
moves several topics or a part watches several.

Two keys of today's pulses have no place in my_marks(firm, case): firm_inbox_pulse follows the last 100 messages of
the OPEN conversation only (0352:386-394), and funnel_pulse takes the area. And the eight topics hold no topic for
the Funil, which is one of the seven live views.

CORRECTED: useLiveRead is called by 7 views, not 9 (atendimento/components/inbox-view.tsx:83,
casos/[id]/components/case-view.tsx:195, inicio/home-view.tsx:249, marketing/conteudo/content-view.tsx:134,
marketing/funil/funnel-view.tsx:184, marketing/site/site-view.tsx:87, protocolo/filing-queue-view.tsx:143). Nine
files import the module; case-action.tsx, drafts-card.tsx and filing-card.tsx do not call the hook.

---------------------------------------------------------------------------------------------------------------------

## Q6. What changes with time alone

CORRECTED: firm_today (0316_filing_screens_follow.sql:258-481) has 13 lines that compare with the clock, not 9:
- with now(): 305 (window closing: wa_window_closes_at(last_inbound_at) < now() + closing_hours), 310 (failed sends
  of 24 h), 373 (capture late), 379 (registration unseen: greatest(r.created_at, m.created_at) of two tables, with a
  not-exists on a third), 387 (capture incomplete), 439, 443, 451 (hearings soon, unresolved, unwarned).
- with today (declared at 274 as the date in America/Sao_Paulo): 331 (complaint overdue), 415 and 421
  (deadline_urgent_on(...) against today), 433 and 458 (publication_watched_since(...) >= today - watch).
- and through helpers: wa_window_open (0019:405), publication_owes_deadline and publication_owes_hearing
  (0040:1135, :1163: a reading's due_since + wait_hours), hearing_unwarned -> notice_recipients (0038:545, 554: an
  adult by birth_date), filing_package_hold -> case_party_is_minor (0025:571), case_facts_reachable (0182:128-129),
  filing_package_lacks_contact (0288:53).
The home's hash is firm_pulse, not firm_today alone: 33 clock reads in 14 functions.
CONFIRMED: case_pulse has 3 in its body (0352:538, 545, 548), and 4 more below it: wa_window_open,
conversation_person_data (0283:144), case_asks_contact (0283:44), publication_triage_states (0104:532).

Not "a stored instant compared with a setting":
- an instant a function computes: client_meeting_due(starts_at), the start of the second day after, in Sao Paulo
  (0352:25; used at 0352:199 and 380-381); wa_team_owes.since, the least of three tables' instants (0352:175-220),
  compared with called_late_minutes (0352:253); client_link_reach.since (0046) compared with link_late_minutes
  (0053:45).
- two settings on one instant: the window that closes (service_window_hours) minus closing_soon_hours (0316:303-305).
- a window that depends on another table: 0316:376-382 (above); publication_owes_deadline.
- a date, with three different midnights: America/Sao_Paulo (0316:274, 0053:25); the session's time zone through
  current_date (0046_client_link_by_one.sql:147, 0283_court_contact.sql:144); each hearing's own zone
  (0053_firm_attention.sql:165: "(h.starts_at at time zone h.time_zone)::date = (now() at time zone h.time_zone)::date").
  "The next local midnight" is one of them.
- an age: birth_date + 18 years (0025:571, 0038:545 and 554, 0182:129, 0046:147, 0283:144).
- a date a function computes from six columns: deadline_urgent_on (0034:1470).
No business-day calendar is read at these two functions' read time (due dates are stored).

"Index reads": of 22 instants these functions compare, 7 have an index that starts with the firm today
(hearings.starts_at, client_meetings.starts_at, deadlines.due_on, admin_complaints.answer_due_on,
publications.triaged_at, wa_conversations.called_at, approvals.created_at); 15 have none
(wa_conversations.last_inbound_at, wa_messages.created_at, djen_captures.captured_at and skipped_at,
publication_readings.due_since, publications.captured_at, case_advances.claimed_at, after and waiting_since,
wa_waits.started_at, case_documents.created_at, client_links.expires_at, people.birth_date,
filing_batches.finished_at, oab_registrations.created_at). Index definitions in REVIEW/db/indexes.json are cut at
220 characters: a long partial index could hide one.

---------------------------------------------------------------------------------------------------------------------

## Q7. The shadow

The pulse bodies call now() directly (case_pulse 3, firm_inbox_pulse 4 at 0352:346, 358, 380, 381, filing_pulse 1 at
0316:85, firm_content_pulse 1 at 0389:278) AND through helpers (firm_pulse: none in its body, 33 below it).
Functions that would have to take the instant, counting the ones that only pass it down: 33.
case_pulse 6, filing_pulse 13, firm_pulse 25, firm_inbox_pulse 1, firm_content_pulse 1, firm_site_pulse 0,
funnel_pulse 0. The 33: case_asks_contact, case_chat_data, case_facts_reachable, case_has_minor_claimant,
case_party_is_minor, case_pulse, civil_court_answer_in_force, civil_court_answerer, client_link_reach,
conversation_person_data, filing_blocker, filing_package_hold, filing_package_lacks_contact, filing_pulse,
firm_content_pulse, firm_inbox_pulse, firm_pending, firm_publication_acks, firm_pulse, firm_team_waits, firm_today,
free_justice_answer_in_force, free_justice_blocker, hearing_unwarned, lawsuit_facts_blocker, notice_recipients,
piece_facts_pending, publication_owes_deadline, publication_owes_hearing, publication_triage_states, wa_open_waits,
wa_team_owes, wa_window_open.
20 of them are also called from outside that set (wa_window_open by 23 other functions, filing_blocker by 7), so
under the design's own expand-only rule (no changed signature) they are 33 second copies, and nothing keeps a copy
equal to the function it copies.

It is not needed. now() does not move inside a transaction ("the current_timestamp family of functions qualify as
STABLE, since their values do not change within a transaction"); no function of the 33 reads clock_timestamp().

What the production shadow cannot prove: 33 of the 105 tables hold no row in production today, among them hearings,
judgment_sessions, admin_complaints, firm_autonomy, notice_stops, wa_optouts, hearing_briefs, case_fees,
money_shares, civil_court_answers, free_justice_answers, residence_declarations, task_comments,
wa_scheduled_messages; 39 more hold 1 to 5 rows (REVIEW/db/row_counts.json). Seven days with no unexplained move
say nothing of a table nobody wrote.

And the shadow cannot prove the list of columns that do not count: the old bodies hash them (Q3), so either every
such write is a hash move with no mark move, against the test's own rule, or the copies are edited to match the list
they are meant to check.

---------------------------------------------------------------------------------------------------------------------

## Q8. The read cache

- The stamp. "It is filled by volatile functions": each statement inside sees a new snapshot. If the revisions are
  read after the value is computed (firm_today takes 80 to 450 ms on this host), a write committed in between is
  stamped as included and the row is served as fresh until fresh_until.
- The key. finance_level (0126_finance_books.sql:74) answers 'none' in a support visit, 'configure' when
  decides_for_firm, else the person's finance_access row. decides_for_firm (0078_module_areas.sql:52) is true for an
  owner or admin only while NO member of the firm is 'socio': one person's change of function changes ANOTHER
  person's finance level. "Changing a role or finance access deletes the rows" must mean the firm's rows.
  firm_today reads the caller's firm_function (0316:281-282) for approvals_mine: same rule.
- Erasure. firm_pending puts the client's full name in its list (0053:52-58), firm_team_waits the contact's name
  (0352:248). Those are in every member's cached row. fresh_until is freshness, not deletion: a row of a member who
  does not come back is never overwritten.
- A support visit: is_impersonated() reads the session id of the token against impersonation_sessions
  (0009_impersonation.sql:55). "Reads uncached and writes nothing" HOLDS as designed, provided the get and the put
  both test it; finance_level already answers 'none' there.
- The assurance level: 64 function bodies call require_aal2(); the read functions named here do not. A cached read
  adds no exposure the direct read does not have. HOLDS.
- Unlogged. "an unlogged table is automatically truncated after a crash or unclean shutdown. The contents of an
  unlogged table are also not replicated to standby servers." Good for a cache. The platform's daily backups are
  physical (platform-facts-supabase.md:79), which leave it empty. But pg_dump writes its rows unless told not to
  ("--no-unlogged-table-data: Do not dump the contents of unlogged tables"): "never in a backup" is true of the
  nightly dump only because the design lists the cache among what it leaves out, and that has to be a flag or an
  exclusion in the script.
- The advisory lock: must be the transaction kind and a try, or a second tab holds one of the 15 pooled connections
  (platform-facts-supabase.md:182) for as long as the first computes.

---------------------------------------------------------------------------------------------------------------------

## Q9. The rollout

"SHARE ROW EXCLUSIVE ... Conflicts with the ROW EXCLUSIVE, SHARE UPDATE EXCLUSIVE, SHARE, SHARE ROW EXCLUSIVE,
EXCLUSIVE, and ACCESS EXCLUSIVE lock modes ... Acquired by CREATE TRIGGER". Reads go on; every write waits.
The runner applies one file in one transaction (scripts/remote-db-gate.mjs:183-191), so a file of 40 tables holds
up to 39 such locks while it waits up to 3 s for the fortieth: writers of the first tables can wait for the sum.
Sorted order orders the DDL against other DDL only. A write that already holds wa_messages and next wants
wa_conversations, while the file holds wa_conversations and waits for wa_messages, is a deadlock, and "Exactly which
transaction will be aborted is difficult to predict": it can be a webhook's or a person's.
Is 3 s realistic? For one table alone, yes after the resize: a write is one PostgREST call, cut at 8 s, usually
milliseconds; with the clock paused the writers left are webhooks, people, soon() and the browser's beat every 60 s.
For forty at once it is not the timeout that is wrong, it is the batch.
UNVERIFIABLE here: whether each CREATE TRIGGER file makes PostgREST reload its schema cache (the platform installs
an event trigger "by default: not re-checked", and a reload was measured at 77.8 s on this host:
platform-facts-supabase.md:143-147). Reading the event trigger's function on staging settles it.

---------------------------------------------------------------------------------------------------------------------

## Q10. Anything else

- Back and forward. The design stops calling revalidatePath for a converted screen. platform-facts-runtime.md:81:
  pages "are reused on browser back and forward"; :89: revalidatePath "causes all previously visited pages to refresh
  when navigated to again". Only 7 views follow the marks. After a write on a case, going back to /casos, /prazos or
  /publicacoes shows the page as it was, with nothing that says so, where today it is read again.
- The heartbeats. platform_settings is "reference" (settings move the platform's revision) and it also holds the
  clock's beat, written every beat (apps/web/clock/main.ts:36), and the browser's, every 60 s
  (lib/court-browser/worker.ts:50 and 304-311, backend.ts:461-465): 1,728 writes a day that would move the platform's
  revision for every tab of every firm. The declaration excludes columns, not rows.
- A trigger that fails fails the write. 159 tables were read or written directly through PostgREST (db-facts.md) and `ops` is not
  exposed, so the trigger function must be a definer with a fixed search path. A PL/pgSQL body is not checked when a
  later migration renames what it joins through: the planned rename of chatwoot_rooms and its members table
  (final-design.md:257) is read by firm_inbox_pulse (0352:367-376).
- "Above". A restore, the move, or the script that rebuilds the development project puts counters back; a tab that
  holds a higher number waits for ever.

---------------------------------------------------------------------------------------------------------------------

## Addendum

- Q7, the smaller way to freeze the instant. The round trips' stand-in runs each request in its own transaction
  (apps/web/src/lib/testing/embedded-db.ts:120-122, one connection, :37), so a journey's "before" and "after" cannot
  share one now() as they stand. 21 of the 33 functions read the clock themselves (case_asks_contact,
  case_facts_reachable, case_party_is_minor, case_pulse, client_link_reach, conversation_person_data,
  filing_package_lacks_contact, filing_pulse, firm_content_pulse, firm_inbox_pulse, firm_pending,
  firm_publication_acks, firm_team_waits, firm_today, notice_recipients, publication_owes_deadline,
  publication_owes_hearing, publication_triage_states, wa_open_waits, wa_team_owes, wa_window_open); the other 12
  only call them. One helper that answers a test-only session setting when it is set, and now() otherwise, put in
  those 21 bodies, freezes the instant with no changed signature and no copy. Not verified: that nothing a client
  can call sets a custom setting (PostgREST exposes only the listed schemas; pg_catalog.set_config is not one).
- Q6, the session's time zone was not read (REVIEW/db/settings.json does not hold it); the runner sets
  America/Sao_Paulo for its tests (scripts/remote-db-gate.mjs:228), which suggests the default is another.
- The design's own alert for the log is sent by the worker ("each beat: ... the mark log over its line"); when the
  worker is the one that stopped, the watch on Vercel reports the beat, not the log. Covered, by the other path.
- The log is one table every write of the product inserts into: any lock on it stronger than a write's (an ALTER, a
  CREATE INDEX that is not concurrent, a CREATE TRIGGER) waits behind open transactions and makes every later write
  of every bumping table wait behind it. It must have no unique index beyond a surrogate key and no foreign key (the
  design says no foreign key; it does not say no unique index), and its shape must change by a new table, never in
  place.

## Verdict in one line

The counter (stored count plus unfolded rows, read in one statement) is sound under Read Committed. What is not
ready is around it: the list of columns that do not count, the time sources, the topics, the rollout's batches, the
fold's place in the beat, and the proofs (the shadow and the write budget) measure less than they claim.
