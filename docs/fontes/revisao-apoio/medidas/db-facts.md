# ONE dev database (the one production uses): facts read on 2026-12-08

Database 146.8 MB; 5 firms, 30 cases, 5 users. 1315 relations, 2057 functions, 323 policies, 472 triggers in public. Migrations applied: 376 (latest 0397_content_slide_sizes_jointly.sql).
Settings: autovacuum=on, effective_cache_size=491528kB, idle_in_transaction_session_timeout=0ms, jit=off, maintenance_work_mem=32768kB, max_connections=60, max_parallel_workers_per_gather=1, pg_stat_statements.max=5000, pg_stat_statements.track=top, random_page_cost=1.1, server_version=17.11, shared_buffers=286728kB, statement_timeout=45000ms, track_functions=none, work_mem=2184kB.
pg_stat_statements window: since 2026-10-21T12:15:22.678Z (dealloc 130).
Storage: backups 7045 objects 104.6 MB; firm-files 57 objects 16.7 MB; firm-files-copy 57 objects 16.7 MB.

## Tables
313 tables; heap 33.9 MB, with indexes and toast 92.7 MB. Rows counted one table at a time: 106836 in all, 86607 of them in market_decisions; 132 tables hold no row. The usage counters (scans, inserts) were lost at the restart of 2026-12-08 12:25Z and cover only the hour after it: since then 284 tables were not written and 107 not read, which proves nothing about a longer span.
Empty tables (132): admin_complaints, agenda_digests, agenda_preferences, ai_provider_health, announcement_dismissals, announcements, billing_operations, billing_webhook_events, blog_comments, blog_posts, case_costs, case_fee_splits, case_fees, case_interview_answers, case_interviews, case_tasks, case_type_filings, case_weather, certificate_inventory, chatwoot_retirements, civil_court_answers, client_consents, client_payment_accounts, closing_goals, consent_acceptances, coupons, court_login_uses, court_screen_maps, dossiers, entitlement_grants, fee_terms, file_copy_removals, filing_batch_codes, filing_batch_notices, filing_lookups, finance_access, finance_accountants, finance_accounts, finance_bill_payments, finance_budgets, finance_closings, finance_entries, finance_imports, finance_invoices, finance_package_sends, finance_receipts, finance_rules, finance_series, finance_statement_lines, finance_statements, firm_attendants, firm_autonomy, firm_calendars, firm_claim_defaults, firm_invitations, firm_message_texts, firm_one_work_cost, firm_one_work_minutes, firm_settlement_floors, firm_site_builds, firm_site_domains, firm_site_files, flight_alerts, free_justice_answers, funnel_followup_rules, funnel_loss_reasons, hearing_briefs, hearing_contacts, hearing_event_removals, hearing_reports, hearing_staff_messages, hearings, help_articles, help_categories, impersonation_sessions, invoices, issued_documents, judgment_sessions, lawsuit_amounts, lawyer_cpfs, lawyer_signature_uses, lead_followup_marks, lead_submissions, leads, marketing_cost_channels, meta_attribution, modules, money_releases, money_shares, money_statements, movements, newsletter_deliveries, newsletter_sends, notice_optins, notice_stops, partner_api_keys, partner_links, partner_members, partners, passenger_welcomes, pax_confirm_links, pax_consent_terms, pax_consents, pax_documents, pax_file_removals, pax_reading_days, pax_travelers, pax_trip_legs, pax_trip_travelers, pax_trips, person_data_requests, purchase_attributions, push_subscriptions, residence_declarations, signup_attribution, subscription_modules, support_authorizations, task_checklist_items, task_comments, template_imports, test_firms, tracked_legs, tracked_trip_documents, tracked_trips, trip_day_messages, usage_alerts, wa_contacts, wa_conversation_notes, wa_optouts, wa_quick_replies, wa_scheduled_messages, weekly_digests.
Rows per table, largest first: market_decisions 86607, radar_population 5571, airports 4008, audit_events 2087, notifications 1257, product_events 892, ai_runs 772, ai_spend 752, case_events 471, schema_migrations 376, publications 321, djen_probes 279, court_units 254, court_comarcas 246, usage_ledger 195, court_forum_areas 189, case_draft_citations 168, radar_bar_counts 135, wa_messages 129, prompt_versions 114, court_systems 90, product_events_daily 68, record_versions 66, platform_settings 62, courts 57, file_copies 57, files 57, market_captures 56, finance_categories 54, ai_tasks 51, wa_waits 47, case_parties 46, people 46, publication_readings 45, deadlines 43, one_work_kinds 43, proceeding_parties 40, court_calendar_days 33, backup_runs 30, case_advances 30, cases 30, wa_conversation_events 30, djen_case_reads 29, access_events 28, case_documents 28, proceedings 27, radar_court_numbers 27, airlines 26, case_forecasts 26, autonomy_decisions 25, proceeding_tracking 25, wa_templates 25, legal_sources 23, proceeding_history_reads 23, import_rows 22, marketing_vendors 22, firm_notice_kinds 21, notice_kinds 20, task_columns 20, case_draft_versions 19, funnel_stages 19, approvals 17, case_drafts 17, publication_actions 16, deadline_acts 15, filing_package_items 15, module_versions 15, one_messages 13, oral_argument_rules 13, draft_templates 12, firm_personality_uses 12, law_areas 12, funnel_follows 11, wa_conversations 11, piece_kinds 9, jurimetry_theses 8, psc_providers 8, extension_links 7, finance_bills 7, import_batches 7, client_links 6, content_arts 6, filing_batches 6, firm_areas 6, firm_site_pages 6, minimum_wages 6, publication_triage_policies 6, team_people 6, firm_modules 5, funnel_card_events 5, meeting_hours 5, memberships 5, organizations 5, piece_fact_checks 5, profiles 5, subscriptions 5, task_events 5, tasks 5, case_papers 4, case_statements 4, connections 4, court_screen_systems 4, deadline_import_rows 4, judgment_paths 4, lawsuit_facts 4, signature_envelopes 4, wa_numbers 4, candidate_events 3, connection_secrets 3, consent_terms 3, filing_packages 3, firm_operations 3, firm_personalities 3, firm_personality_requests 3, firm_site_topics 3, flight_checks 3, flight_segments 3, funnel_cards 3, onboarding_state 3, payroll_lines 3, product_modules 3, bill_reminders 2, candidate_comments 2, candidate_marks 2, chatwoot_room_members 2, chatwoot_rooms 2, content_pieces 2, court_notes 2, djen_captures 2, firm_signers 2, lawyer_filing_ways 2, oab_registrations 2, pop_runs 2, pops 2, proceeding_lawyers 2, proceeding_signers_seen 2, vacancy_criteria 2, candidates 1, case_document_answers 1, case_pauses 1, chatwoot_accounts 1, chatwoot_deletions 1, chatwoot_staff 1, client_meetings 1, client_notices 1, content_readings 1, content_settings 1, court_calendar_years 1, court_filing_channels 1, court_payment_paths 1, deadline_imports 1, filing_access_asks 1, filing_lookup_asks 1, filing_receipts 1, filing_submissions 1, filing_waits_reminders 1, finance_cost_centers 1, firm_area_script_requests 1, firm_area_scripts 1, firm_brands 1, firm_colleague_areas 1, firm_colleagues 1, firm_filing_ways 1, firm_marketing_terms 1, firm_payment_info 1, firm_referrals 1, firm_site_articles 1, firm_site_diagnoses 1, firm_site_members 1, firm_sites 1, marketing_segments 1, meeting_settings 1, partner_invitations 1, pax_firm_clauses 1, payroll_months 1, plans 1, team_room_messages 1, team_room_reads 1, test_chats 1, vacancies 1, vacancy_interviewers 1.
Columns: 4132 in all; widest: case_drafts 62, cases 54, publications 54, content_pieces 49, deadlines 48, wa_conversations 47, finance_bills 38, case_statements 37, lawsuit_facts 36, organizations 36, hearings 35, wa_messages 35.
Largest: market_decisions 58.9 MB (86607 rows); publications 1.6 MB (321 rows); audit_events 1.3 MB (2087 rows); ai_runs 1.3 MB (772 rows); notifications 1.1 MB (1257 rows); product_events 0.9 MB (892 rows); radar_population 0.9 MB (5571 rows); prompt_versions 0.6 MB (114 rows); ai_spend 0.5 MB (752 rows); airports 0.5 MB (4008 rows); case_events 0.4 MB (471 rows); case_drafts 0.3 MB (17 rows); module_versions 0.3 MB (15 rows); wa_messages 0.3 MB (129 rows); deadlines 0.3 MB (43 rows).
Most sequentially scanned: memberships seq 6591 / idx 140 (5 rows); proceedings seq 2743 / idx 3212 (27 rows); residence_declarations seq 2243 / idx 0 (0 rows); case_parties seq 1505 / idx 19820 (46 rows); hearings seq 1389 / idx 91 (0 rows); case_papers seq 1361 / idx 2 (4 rows); firm_modules seq 1342 / idx 143 (5 rows); signature_envelopes seq 1288 / idx 0 (4 rows); case_drafts seq 1285 / idx 1349 (17 rows); client_links seq 1264 / idx 0 (6 rows); firm_brands seq 1190 / idx 29 (1 rows); profiles seq 818 / idx 0 (5 rows); wa_conversations seq 694 / idx 403 (11 rows); djen_case_reads seq 693 / idx 20 (29 rows); firm_autonomy seq 677 / idx 0 (0 rows); filing_submissions seq 509 / idx 0 (1 rows); subscriptions seq 423 / idx 0 (5 rows); airlines seq 397 / idx 219 (26 rows); connections seq 397 / idx 0 (4 rows); filing_packages seq 380 / idx 22 (3 rows).
Most triggers: proceedings 20, approvals 13, case_documents 11, publications 11, cases 10, wa_conversations 10, case_drafts 9, hearings 9, memberships 9, wa_messages 8, flight_segments 6, lawsuit_facts 6, case_statements 5, connections 5, draft_templates 5.
Most indexes: publications 20, finance_bills 12, case_drafts 10, client_notices 10, deadlines 10, tasks 10, hearings 9, wa_conversations 9, wa_messages 9, cases 8, funnel_cards 8, market_decisions 8, proceeding_tracking 8, case_documents 7, djen_captures 7.

## Indexes
995 indexes, 50.2 MB (the heap is 33.9 MB). Scan counters cover only the hour since the restart, so an unused index cannot be told from them: judge an index from the queries in the code. Indexes that are neither unique nor primary: 363.

## Functions
2057 functions (2053 names) by language: plpgsql 1479, sql 577, internal 1; security definer: 1857; volatility: v 1136, s 770, i 151 (v volatile, s stable, i immutable). Source: 3.1 MB.
Executable by authenticated: 732; by anon: 46; by service_role: 2057. Trigger functions: 178 for 472 triggers.
Longest: case_standing 29.1 kB, firm_cases 23.4 kB, notice_candidates 20.9 kB, record_draft_work 19.0 kB, one_work_acts 17.1 kB, record_publication_reading 15.6 kB, test_court_act 14.2 kB, one_open_djen_case 14.1 kB, one_open_case_from_alert 12.7 kB, case_draft_filled 12.6 kB, record_template_import 12.6 kB, case_pulse 12.3 kB, apply_document_check 11.5 kB, firm_portfolio_page 11.4 kB, record_djen_capture 11.1 kB, firm_channel_results 11.0 kB, save_proceeding 10.9 kB, firm_today 10.7 kB, funnel_follow_now 10.2 kB, finance_decide_lines 10.1 kB, case_paper_filled 10.1 kB, case_draft_to_work 9.4 kB, save_hearing 9.3 kB, advance_case_steps 8.7 kB, one_join_conversation_media 8.4 kB.

## What reached the database through PostgREST since the statistics began
1542967 requests, 70268 s of execution. 533 functions were called at least once by RPC; 159 tables were read or written directly. Of the 2053 function names, 1520 were never called by RPC (many are helpers called from inside others or triggers; the statistics do not count nested calls, track_functions is off).

| name | roles | calls | mean ms | max ms | total s |
|---|---|---|---|---|---|
| firm_today | authenticated | 8619 | 452 | 7963 | 3895 |
| case_pulse | authenticated | 10269 | 372 | 7853 | 3823 |
| firm_pending | authenticated | 8549 | 352 | 7968 | 3006 |
| claim_letterhead_paper | service_role | 195186 | 15 | 7666 | 2833 |
| reserve_client_notices | service_role | 20706 | 125 | 7698 | 2580 |
| firm_filing_attention | authenticated | 5512 | 465 | 7951 | 2564 |
| firm_finance_attention | authenticated | 4605 | 470 | 7944 | 2167 |
| org_entitlements | authenticated | 18707 | 112 | 7035 | 2098 |
| claim_court_login_check | service_role | 118335 | 15 | 7496 | 1803 |
| record_market_day | service_role | 18194 | 79 | 7401 | 1439 |
| firm_hearings | authenticated | 5265 | 266 | 5797 | 1398 |
| firm_team | authenticated | 7382 | 174 | 4551 | 1284 |
| case_notices | authenticated | 1220 | 1039 | 7946 | 1268 |
| claim_content_art | service_role | 2713 | 420 | 7819 | 1140 |
| firm_publication_acks | authenticated | 5423 | 197 | 5565 | 1069 |
| firm_outcome_attention | authenticated | 4585 | 231 | 7527 | 1057 |
| firm_deadlines | authenticated | 2617 | 375 | 6369 | 982 |
| claim_filing_batch | service_role | 118330 | 8 | 7708 | 980 |
| claim_pax_document_readings | service_role | 12069 | 73 | 7976 | 884 |
| platform_settings | service_role+authenticated+anon | 47788 | 17 | 7552 | 813 |
| filing_access_owed | service_role | 3397 | 230 | 7072 | 780 |
| settle_publication_readings | service_role | 13698 | 56 | 7112 | 770 |
| claim_wa_outbox | service_role | 18674 | 40 | 6587 | 754 |
| chat_questions_owed | service_role | 7429 | 91 | 6219 | 674 |
| my_task_attention | authenticated | 931 | 656 | 7341 | 611 |
| document_reuses_due | service_role | 8186 | 74 | 7901 | 603 |
| claim_case_statements | service_role | 13731 | 41 | 7842 | 564 |
| firm_team_waits | authenticated | 806 | 677 | 6278 | 546 |
| publication_acks_owed | service_role | 9951 | 54 | 3167 | 533 |
| firm_djen_outage | authenticated | 4105 | 129 | 6488 | 531 |
| firm_team_attention | authenticated | 804 | 647 | 7846 | 520 |
| firm_pulse | authenticated | 1243 | 392 | 7941 | 488 |
| claim_case_drafts | service_role | 13791 | 35 | 6524 | 488 |
| firm_cases | authenticated | 681 | 709 | 7841 | 483 |
| trip_day_trips | service_role | 8077 | 57 | 5267 | 459 |
| claim_piece_fact_checks | service_role | 8028 | 55 | 7980 | 438 |
| claim_case_documents | service_role | 13797 | 32 | 6571 | 436 |
| firm_case_stock | authenticated | 357 | 1222 | 7902 | 436 |
| expire_template_imports | service_role | 12505 | 35 | 7084 | 434 |
| claim_package_signatures | service_role | 13712 | 31 | 5764 | 424 |
| case_document_needs | authenticated | 610 | 689 | 6901 | 420 |
| track_product_event | authenticated | 1561 | 264 | 7167 | 413 |
| claim_conversation_turns | service_role | 18647 | 22 | 6431 | 402 |
| memberships | authenticated+service_role | 20041 | 20 | 2532 | 397 |
| claim_publication_triage | service_role | 14051 | 28 | 7487 | 389 |
| case_links_owed | authenticated | 1144 | 337 | 6868 | 385 |
| claim_flight_alerts | service_role | 18339 | 21 | 7191 | 385 |
| claim_publication_readings | service_role | 13773 | 27 | 3398 | 377 |
| firm_one_work | authenticated | 226 | 1654 | 7951 | 374 |
| claim_deadline_counts | service_role | 13728 | 27 | 5779 | 369 |
| prepare_djen_case_reads | service_role | 1258 | 287 | 6272 | 361 |
| intermediate_pieces_owed | service_role | 4140 | 86 | 6018 | 358 |
| signature_links_owed | service_role | 7435 | 47 | 7911 | 350 |
| account_asks_owed | service_role | 10621 | 33 | 4059 | 349 |
| interview_resumes_owed | service_role | 10391 | 33 | 5304 | 347 |
| claim_filing_submissions | service_role | 10030 | 34 | 6038 | 343 |
| interviews_to_start | service_role | 10391 | 32 | 5627 | 337 |
| claim_filing_packages | service_role | 13711 | 24 | 7780 | 331 |
| case_free_justice | authenticated | 725 | 439 | 6362 | 318 |
| claim_case_advances | service_role | 9666 | 33 | 7735 | 318 |

Most called: claim_letterhead_paper 195186, claim_court_login_check 118335, claim_filing_batch 118330, profiles 53207, prompt_versions 48095, platform_settings 47788, reserve_client_notices 20706, memberships 20041, org_entitlements 18707, claim_wa_outbox 18674, claim_conversation_turns 18647, claim_flight_alerts 18339, record_market_day 18194, ai_providers_down 15907, publications 15364, product_modules 14691, claim_publication_triage 14051, claim_case_documents 13797, claim_case_drafts 13791, claim_publication_readings 13773, claim_case_statements 13731, claim_wa_media 13731, claim_deadline_counts 13728, claim_package_signatures 13712, claim_filing_packages 13711, approve_case_drafts_unattended 13700, settle_publication_readings 13698, approvals 13138, claim_template_imports 12569, expire_template_imports 12505, claim_pax_document_readings 12069, account_asks_owed 10621, interview_resumes_owed 10391, interviews_to_start 10391, interviews_open 10391, case_pulse 10269, claim_filing_submissions 10030, publication_acks_owed 9951, claim_case_advances 9666, newsletter_sends 9656.

By role: service_role 1223297 requests (33216 s), authenticated 313044 (36791 s), anon 6624 (261 s).