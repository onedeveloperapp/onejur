# Verifier "numbers": every [m] number and the arithmetic of final-design.md

Checked on 2026-12-08 against REVIEW only (db/rpc_calls.json, db/functions.json, db/tables.json, db/triggers.json,
db/indexes.json, db/row_counts.json, findings-full.json, out/*.md, host-facts.md, measured-extra.md, db-facts.md,
code-facts.md, route-table.txt, design/platform-facts-*.md). Two read-only git commands on the repository
(git show HEAD:package.json, git grep -c on HEAD). Nothing was run against a database or a server.
Scripts: numbers-n1.mjs, numbers-n1c.mjs, numbers-n1d.mjs, numbers-n12.mjs, numbers-lists.mjs (this folder).
The explicit list of every function in each class of N1 is in numbers-classes.txt.

Verdict words: confirmed (I recomputed it), corrected (the evidence gives another number), unverifiable.

## Mismatches worth fixing before the owner reads it (most material first)

1. "under 3,000 [requests a day] with the optional wake" (lines 171, 245, 275). The parts the text lists give
   288 + 2,880 + 360 + 900 + 800 = 5,228, not under 3,000. Without the wake 288 + 17,280 + 360 + 900 + 800 = 19,628
   (about 20,000: right). During the first 30 days 288 + 17,280 + 2,500 + 900 + 800 = 21,768.
2. "6,544 s in 48 days, about 136 s a day [m background-work-3]" (lines 32, 101). The verified finding
   background-work-3 corrected it: the listed front functions sum to 263,804 calls and 6,026 s (recomputed here:
   6,026.3 s), of which 118,335 calls / 1,803 s are the court-login loop already inside the "three VPS loops";
   the sweeps' own part is 145,469 calls / 4,223 s. Per day: 125 s (all), 88 s (sweeps only), not 136 s.
3. "Not RLS: 2.5% of database time [m db-schema-6]" (lines 31, 347). The verified db-schema-6 says 2.3%
   (187,265 requests, 1,583 s; recomputed 1,582.8 s = 2.25%), about 3% with the two invoker functions that run
   under RLS (firm_pulse 487.5 s + radar_states 40.5 s: 2,110.8 s = 3.0%). 2.5% is the uncorrected figure, which
   counted firm_autonomy (an RPC, 190 s) as a table read.
4. "the read models cost 110 to 1,650 ms over empty tables [m db-hot-paths-4]" (line 29). The verified
   db-hot-paths-4 says 65 to 3,940 ms (280 ms weighted over 125,779 calls); 110 to 1,650 is the auditor's
   uncorrected summary. rpc_calls.json: firm_case_journey 64.5 ms, firm_one_timeline 3,941.7 ms.
5. "a client's link 16 to 19" (lines 17, 165). Verified request-fanout-11: 16, 18 when the firm has a logo
   ("18, not 19"); the token resolved 16 times (right in the design).
6. "a case 107 to 127 in 13 to 15 hops" (line 17). Verified request-fanout-2: 10 to 15 hops; round trips about
   100 to 120 own, floor about 104 with the fixed path, so 107 to 127 total stands as the report's table.
7. "about 4% of robot requests did work" (line 16). Verified background-work-1: about 4 to 6%. The auditor's own
   table gives 3.9% (29,580 + 18,194 record_market_day of 1,223,297).
8. Rebuild "about 110 to 130 days" (lines 7, 57, 335). The parts given sum to 30 + 64 + 8..10 + 12..15 = 114 to 119
   (113 to 118 with 107 x 0.5 + 38 x 0.25 = 63.0, which the text rounds to "about 64"). The upper bound 130 is not
   derived from anything shown.
9. "Every phase taken: about 130 to 170 days" (lines 57, 194). Phases 0 to 8 sum to 124 to 163. With the owner's
   date (1 day) 125 to 164. With Next 16 (4 to 8, "not estimated") 129 to 172. With the optional rewrite of the
   client's link (8 to 12) 137 to 184. So 130 to 170 holds only with Next 16 in and the rewrite out; the text says
   neither.
10. Phase ranges against their items: phase 3's items sum to 23.0 (the stated range is 18 to 23: its top);
    phase 4's sum to 32.5 (27 to 33: near its top). So the items of phases 0 to 4 sum to about 103.5 to 104.5 days
    (14 + 6.5..7.5 + 17 + 10.5 + 23 + 32.5), and the low end 87 is not supported by any item list.
11. "Push to live ... about 28 to 30 min" (line 283). verify 22 min 35 s + deploy 7 to 10 min = 29 min 35 s to
    32 min 35 s, before the two migrate steps: about 30 to 33.
12. "US$0.15 to 0.45" a draft (line 128). 25,000 x 4/1e6 = 0.10; 16,000 x 20/1e6 = 0.32; the maximum is 0.42. The
    low end 0.15 needs an output of 2,500 tokens, which the text does not state. Nor does it say whether a revision
    resends the previous draft as input.
13. "609 s a day [29,219 s / 48.04]" (line 275): 29,219 / 48.04 = 608.2. Trivial.
14. "15,966 s" and "52,524 s" (line 15): rpc_calls.json gives 15,964.6 s (digest and two verified findings say
    15,965) and a sum of 52,522.6 s; 74.75% either way. Trivial.
15. CI money is said three ways: "US$30 to 45" (lines 7, 124), "US$32 to 46" (line 122), "US$15 to 45" (lines
    284, 309). 32 to 46 is what the arithmetic gives at 150 to 200 pushes; 15 is the "about half once CI is cut".
16. 200 firms "100 to 230 GB of disk" (line 126): four times the 50-firm 25 to 60 GB is 100 to 240.

## N1 database time by class (recomputed)

Total: 738 rows, 1,542,967 requests, 70,267.9 s. Window: statistics reset 2026-10-21T12:15:22Z to
2026-12-08T13:19:49Z = 48.04 days.

| Class | Rows (role) | Calls | Seconds | Share | Design says |
|---|---|---|---|---|---|
| A1 three VPS loops (claim_letterhead_paper, claim_court_login_check, claim_filing_batch, claim_content_art) | 4 (service_role) | 434,564 | 6,756.0 | 9.61% | 6,756 s: confirmed |
| A2 sweep polls by the strict name pattern, loops excluded | 93 (service_role) | 470,947 | 19,514.3 | 27.77% | |
| A3 sweep front functions outside the pattern (the auditor's "22 named") | 22 by the auditor; 19 reconstructed | 111,050 by difference; 111,034 mine | 2,948.7 by difference; 2,948.4 mine | 4.20% | |
| A2 + A3 sweep polls | | 581,997 | 22,463.0 | 31.97% | 22,463 s: confirmed as the auditor's classification |
| A robots' polls and loops | | 1,016,561 | 29,219.0 | 41.58% | 29,219 s (41.6%): confirmed as the auditor's classification |
| B ten attention functions, every caller | 10 (authenticated) | 43,939 | 15,964.6 | 22.72% | 15,966 s (22.7%): 1.4 s high |
| C pulses (name ends _pulse; case, firm, firm_inbox, firm_content, funnel) | 5 (authenticated) | 12,817 | 4,402.4 | 6.27% | 4,402 s (6.3%): confirmed |
| D identity (memberships, profiles, product_modules, org_entitlements, firm_finance_access) | 5 (authenticated) | 78,601 | 2,936.6 | 4.18% | 2,937 s (4.2%): confirmed |
| A + B + C + D | | | 52,522.6 | 74.75% | 52,524 s, 74.7%: confirmed (1.4 s high) |

No (function, role) pair is in two classes (numbers-lists.mjs: 0 duplicates). A is service_role only; B, C, D
authenticated only. pg_stat_statements tracks top-level statements only, so the attention functions that
firm_pulse runs inside itself are counted once, in firm_pulse.

What the class A3 is: the auditor's appendix names the pattern "and 22 named front functions (notice_firms,
interviews_open, market_days_due, ai_providers_down, close_cases_by_one ...)". The full list is nowhere in REVIEW.
581,997 - 470,947 = 111,050 calls and 22,463 - 19,514.3 = 2,948.7 s are its size by difference. 19 names
reproduce it to 16 calls and 0.3 s: ai_providers_down, approve_case_drafts_unattended, interviews_to_start,
interviews_open, trip_day_trips, sessions_to_count, notice_firms, signature_envelopes_to_poll,
signature_cancels_to_send, market_plan_captures, close_cases_by_one, money_releases_pending,
chatwoot_claim_conversations, files_to_copy, refresh_case_forecasts, orphaned_firm_files, send_due_wa_messages,
interview_for_work, record_usage_day. Three tiny functions close the rest. This is a fit, not the auditor's list:
it shows the number is reachable, and that A3 holds functions that do work when called (refresh_case_forecasts
239 s, record_usage_day 141 s) beside pure questions.

### 26,270 s against 29,219 s
26,270.3 s (905,511 calls, 97 functions, 37.39%) is every service-role function whose name matches
^(claim_|reserve_|expire_|settle_|prepare_) or (_owed|_due)$, the four loop functions included
(recheck.mjs line "service: claim/owed/due/reserve/expire/settle/prepare").
29,219.0 s is that same set plus the auditor's 22 front functions that carry no such name: 26,270.3 + 2,948.7.
So: 26,270.3 = loops 6,756.0 + strict-pattern sweep polls 19,514.3; 29,219.0 = loops 6,756.0 + sweep polls
22,463.0. The difference, 2,948.7 s (4.2 points, 111,050 calls), is the hand-named part. The strict figure can be
recomputed by anybody from the file; the 41.6% depends on a list that is not on file. The verified finding
background-work-1 already says the sweeps' polls are "roughly 536 to 582 thousand" by name.
Honest statement for section 1: 37.4% by name alone, 41.6% with the auditor's named first questions; the four
classes together 70.6% (49,573.9 s) to 74.7%.

## N2 requests
- 1,542,967: confirmed. 79.3% service role (1,223,297): confirmed; the service role is also webhooks, the test
  chat and the work done right after an answer (verified background-work-1), so "robots" is a little wide.
- 28.2% three loops (434,564): confirmed. 47.5% claim_* (733,158; 46 names called, all service role): confirmed.
  These nest: the loops are 59% of the claim_* calls, and both are inside the 79.3%.
- "about 4% did work": corrected to 4 to 6% (see mismatch 7).
- 32,118 a day = 1,542,967 / 48.04: confirmed (infra-topology writes 32,115).
- 1.69% of one core = 70,268 / (48.04 x 86,400) = 1.693%: confirmed. It is statement time of the PostgREST roles,
  IO wait included, other roles excluded (verified infra-topology-9).

## N3 one view
- Home 36 to 40: confirmed (request-fanout-4, verified). About 67 = 36 + 20 + 11: confirmed as the report's sum
  on the low end (40 + 20 + 11 = 71).
- Case 107 to 127: confirmed as the report's table (100 to 120 own + 7); hops corrected to 10 to 15.
- Client's link: corrected to 16 to 18; token resolved 16 times confirmed.
- 7 fixed round trips (2 auth + 5 database; 8 for an account with no factor): confirmed (request-fanout-5, -6).
- Hop 120 to 220 ms: confirmed (host-facts.md).

## N4 an open tab
- Idle home: 22 requests and 5.6 s (live-and-polling 2.4, unverified table), about 20 plus the bell and 5.6 s
  (db-hot-paths-5, verified; means sum to 5.62 s). "20 to 22 and 5.6 s": confirmed. live-and-polling-1 (verified)
  puts one center tick at 17 to 21 PostgREST requests, so 21 to 25 is also defensible.
- Case while ONE works: 49 requests and 15.6 s is the live-and-polling table (30 pulses + 19; 30 x 372 ms +
  4.45 s). The verified db-hot-paths-5 says the next pulse waits for the answer: 23 to 30 pulses a minute, 9 to
  11 s of pulse. So 49 and 15.6 s are the upper end: 42 to 49 requests, 13 to 15.6 s.

## N5 memory
426 MB, 460 to 790 MB of a 1 GB swap, 1.5 MB fresh and 18 MB after the home's reads, 10 TB read since boot
(47 days) for 147 MB (db_size.json: 153,900,723 bytes = 146.8 MiB), stalled from 03:18Z until the restart at
12:25Z (9 h 07 min): all confirmed in host-facts.md. "ten connections are 9% of 2 GB" (line 287): 180 / 2,048 =
8.8%, confirmed.

## N6 money
- 25 + 15 + 10 + 10 - 10 = 50: confirmed against platform-facts-supabase 1 (Pro 25, Small 15, Micro 10 twice,
  credit 10; the facts' own example is 40 with one Micro, "a staging Micro adds $10").
- Vercel US$20, one seat, US$20 of usage credit: confirmed (platform-facts-runtime 1.6).
- Total "about US$71": 50 + 20 + under 1: confirmed.
- GitHub: 23 + 16 + 8..11 = 47 to 50 billed minutes x 0.006 = US$0.28 to 0.30; US$12 / 0.006 = 2,000 minutes / 48
  = 41.7 pushes; (150 - 41) x 0.29 = 31.6; (200 - 41) x 0.29 = 46.1: confirmed. The plan (GitHub Free) and the
  push rate are assumptions, as the text says. origin/main received 251 commits in the last 30 days (git log),
  which is commits, not pushes.
- Old project 14 days: Micro 0.01344 x 336 h = 4.52; Small 0.0206 x 336 h = 6.92: "about US$5 to 8" is a little
  high at the top; fine as "about".
- 50 firms, Supabase: 25 + 60 + 10 + 10 - 10 = 95 or 25 + 110 + 10 + 10 - 10 = 145; disk (25 - 8) x 0.125 = 2.13
  or (60 - 8) x 0.125 = 6.50; files (700 - 100) x 0.0213 = 12.78. 109.9 to 164.3: "US$110 to 165" confirmed.
  Assumptions check: 250,000 x 10 x 0.29 MB = 725 GB ("about 700"); 0.29 MB = 16.7 MB / 57 objects (0.293);
  60 GB = 7.2 MB / 30 cases x 250,000. The low 25 GB has no stated basis.
- 50 firms, total: low 110 + 20 + 15 + 20 + 5 + 15 = 185; high 165 + 40 + 80 + 20 + 5 + 45 = 355 (325 with the
  US$50 worker). "about US$190 to 360": 5 high at both ends, fine as "about".
- 200 firms "about US$480 to 900": unverifiable, the text shows no arithmetic. With the 50-firm unit prices the
  Supabase part is 25 + 110..210 + 10 + 10 - 10 + disk 11.5..27.75 (..29 at 240 GB) + files (3,000 - 100) x
  0.0213 = 61.8 + PITR 100 = about 318 to 435; with two worker machines (30 to 160), Vercel 20 to 40, e-mail 20,
  bucket about 20, CI 15 to 45 the sum is about 425 to 720. 480 to 900 needs usage the text does not list.

## N7 AI
- Opus US$4 / US$20 per million: confirmed (platform-facts-runtime 7.1; out/ai-layer.md line 3).
- 60,000 characters at 3 to 3.5 characters a token = 17,100 to 20,000 tokens for the library alone; 25,000 input
  with the system prompt (9.1 k characters), template, facts and the defence is an estimate the text labels [e].
- 0.10 input + up to 0.32 output = up to 0.42: "0.15 to 0.45" corrected to "0.10 + output; at most 0.42"; the low
  end's output (2,500 tokens) is not stated.
- 500 pieces with one revision = 1,000 runs x 0.15..0.45 = US$150 to 450: arithmetic confirmed (each revision
  resends everything: out/ai-layer.md line 44). x 50 = 7,500 to 22,500: confirmed. "At least 20 times the
  infrastructure": 7,500 / 360 = 20.8: confirmed.
- Consistency with the capacity table: 25 drafts a working day x about 21 days = 525 a month, close to 500.
  1,250 = 50 x 25; 5,000 = 200 x 25; 1,250 x 3 min = 62.5 h: 2.6 at once round the clock, 7.8 in 8 hours;
  6,000 x 20 s = 33.3 h: 1.4 to 4.2 at once; 576 = 2 x 288; 864 = 3 x 288: all confirmed.

## N8 background idle day
- 288 beats; 17,280 = 2 x 8,640 (two processes every 10 s); 2,880 = 2 x 1,440; hourly net 24 x 105 = 2,520
  ("about 2,500"): confirmed. "about 360" after 30 days, "about 900" and "about 800" have no stated basis.
- "about 20,000": 19,628, confirmed. "under 3,000 with the wake": corrected to about 5,200 (mismatch 1).
- From phase 0 until phase 3 there are three loops, so 3 x 8,640 = 25,920 cheap asks (section 7 uses this: 25,000
  + 25,920 = 50,920, "about 51,000": confirmed).
- 22,463 s / 581,997 = 38.60 ms: confirmed. 16,841 x 0.0386 = 650.1 s; 16,841 x 0.005 = 84.2 s: confirmed.
  16,841 = 45 x 288 + 14 x 144 + 13 x 96 + 9 x 48 + 7 x 24 + 17: confirmed; it is sweep runs a day, not requests
  (the auditor counts about 66 requests per idle beat, about 25,000 a day). The measured mean of this class over
  the window is 581,997 / 48.04 = 12,115 polls and 467.6 s a day, so "650 s" is a hypothetical, above today's
  measured 468 s.
- Cheap asks 17,280 x 1..3 ms = 17.3 to 51.8 s: confirmed.

## N9 path days
| Phase | Stated | Sum of items |
|---|---|---|
| 0 | 12 to 15 | 14.0 (1 + 1 + 1.5 + 1 + 1.5 + 2 + 2 + 1 + 2 + 0.5 + 0.5) |
| 0b | 6 to 8 | 6.5 to 7.5 |
| 1 | 15 to 19 | 17.0 |
| 2 | 9 to 11 | 10.5 (the night included) |
| 3 | 18 to 23 | 23.0 |
| 4 | 27 to 33 | 32.5 |
| 5 | 10 to 18 | no item days |
| 6 | 12 to 15 (+8 to 12) | 13.5 |
| 7 | 11 to 14 | 13.5 |
| 8 | 4 to 7 | 6.5 (3.5 without the squash) |
Sums of the stated ranges: phases 0 to 4 = 87 to 109 (confirmed); cumulative stops 12..15, 33..42, 42..53, 60..76,
87..109 (confirmed). Phases 0 to 8 = 124 to 163; + owner's date 125 to 164; + Next 16 129 to 172; + rewrite
137 to 184.

## N10 the rebuild
30 = 60% of 50: confirmed. 107 x 0.25 = 26.75 ("27"); 30 + 27 + 5 = 62 ("about 60"): confirmed against
proposal-scratch.md line 270. 107 pages: code-facts.md. 38 journeys: 38 files in test:db:roundtrip of
package.json at HEAD. 181 tables with rows = 313 - 132: confirmed. 107 x 0.5 + 38 x 0.25 = 63.0. Total 114 to 119,
not 110 to 130. "Five to six months": 110..130 / 21 = 5.2 to 6.2.
"about 6 migration files a day [378 in ten weeks]": 378 / 70 days = 5.4; the verified infra-topology-2 gives
about 333 in 48 days, 6.9 a day. 378 .sql files at HEAD (git ls-files).

## N11 section 7, "today" column
Host, round trip, "2 auth + 5", home 36 to 40 / about 67, 18.4 s + 4.3 s (db-hot-paths-3, verified), case
107 to 127, idle tab 20 to 22 / 5.6 s, 36 of 42 functions and 12 tables (security-and-invariants-1, verified),
772 kB, 469 kB, 22 min 35 s and 15 min 15 s, 7 to 10 min, 1,077 runs (start_ai_run calls in 48 days; the
ai_runs table holds 772 rows today): confirmed. Median of the 17 logged routes = 615 kB (route-table.txt; sorted
270, 281, 368, 542, 545, 578, 585, 608, 615, 640, 646, 668, 689, 711, 745, 758, 772): confirmed. Public home
201 kB: confirmed.
Derived: 67 - 6 - 20 - 8 = 33; 107 - 6 = 101 and 127 - 6 = 121; 25,000 + 3 x 8,640 = 50,920; 22,463 / 48.04 =
467.6: confirmed. 29,219 / 48.04 = 608.2 (609 written). Case tab 49 / 15.6 s: upper end (N4). Push to live
28 to 30: corrected to 30 to 33.

## N12 counts
313 tables, 132 empty (181 with rows), 2,057 functions (2,053 names), 732 executable by a signed-in person
(1,325 backend-only), 472 triggers, 231 calling guard_impersonation_readonly, 995 indexes, 52 claim_* functions
(30 _owed, 27 _due, 21 reserve_): all recomputed from db/*.json, confirmed. The browser calls 22: verified
db-functions-5, not recomputed. About 46,000 dead lines (45,900), 686 of 884 icon files: residue report,
confirmed there. Residue 768 s = 1.09% (verified residue-1 re-sums 767 s). Passenger module 3.2%: confirmed
only with seven functions (2,267.7 s, 3.23%); the four the auditor names sum to 1,885.2 s, 2.68%. RLS 2.5%:
corrected to 2.3% (about 3% with invoker functions). 6,544 s: corrected to 6,026 s.
Other counts in the text: 1,967 call sites in 415 files (1,198 + 769), 1,036 RPC names, 105 sweeps, 64 soon()
sites, 24 daily and hourly sweeps (7 + 17), 164 of 174 MUI files (platform-facts-runtime 4.1), 99 files and
16,464 lines, 26% superseded text (25.9%), 40% of the database in market_decisions (58.9 / 146.8), (238 + 12)
x 3 = 750: confirmed. getMemberContext: 414 occurrences in 145 files at HEAD (the text says 410 call sites).
"377 thousand TypeScript lines, tests apart": code-facts.md gives 457,090 - 81,903 = 375,187. "about 238 tables
with org_id" and "75 without": not in any REVIEW source I could find (313 - 238 = 75 is consistent).
"tables 313 to about 324": the objects listed are 9 in ops plus 4 later = 326.
