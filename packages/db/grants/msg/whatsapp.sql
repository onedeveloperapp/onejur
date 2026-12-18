-- The firm's WhatsApp (docs/PLANO.md F4): a person of the firm reads its conversations under their policies and through
-- the definer reads; who manages the firm account connects and disconnects the number; a person writes through the
-- outbox; the app's server role applies a vendor's delivery after checking its signature and reads the simulator's
-- page; the worker sends what the outbox holds.
grant select on msg.numbers, msg.contacts, msg.conversations, msg.messages, msg.stops to authenticated;
grant execute on function api.whatsapp_connect(uuid, text, text, text, text, text) to authenticated;
grant execute on function api.whatsapp_disconnect(uuid) to authenticated;
grant execute on function api.whatsapp_view() to authenticated;
grant execute on function api.conversations_list(text, int, text, text, text, uuid, text) to authenticated;
grant execute on function api.conversations_counts(text, text, uuid, text) to authenticated;
grant execute on function api.conversation_thread(uuid, int) to authenticated;
grant execute on function api.message_send(uuid, text) to authenticated;
grant execute on function api.conversation_hold(uuid, text) to authenticated;
grant execute on function api.conversation_pass(uuid, uuid, text) to authenticated;
grant execute on function api.whatsapp_deliver(text, jsonb) to app_server;
grant execute on function api.whatsapp_simulator_thread(text, text) to app_server;
grant execute on function
  worker.message_send_claim(uuid),
  worker.message_sent(uuid, text, text, text),
  worker.reconcile_message_send()
to app_worker;
-- OneJur's turn (parity AT-019 to AT-021, AT-027): read and applied by the worker.
grant execute on function worker.turn_target(uuid), worker.turn_apply(uuid, jsonb, text), worker.reconcile_turn() to app_worker;
-- An audio a client sent, heard so the turn reads what was said (the user, 2026-12-16).
grant execute on function worker.audio_transcribe_target(uuid), worker.audio_transcribed(uuid, text, text),
  worker.reconcile_transcribe_audio()
to app_worker;
-- The team's notes and the firm's ready answers (parity AT-050, AT-056).
grant select on msg.notes, msg.quick_replies, msg.conversation_flow to authenticated;
grant execute on function api.note_add(uuid, text, uuid[]) to authenticated;
grant execute on function api.quick_reply_save(uuid, text, text) to authenticated;
grant execute on function api.quick_reply_remove(uuid) to authenticated;
grant execute on function api.quick_replies() to authenticated;
-- The team's rooms (parity AT-055): managed by who manages the firm or a sócio, read and written by who is in.
grant select on msg.team_rooms, msg.team_room_members, msg.team_room_messages to authenticated;
grant execute on function api.room_save(uuid, text, uuid[]) to authenticated;
grant execute on function api.room_archive(uuid, boolean, text) to authenticated;
grant execute on function api.room_post(uuid, text, uuid[]) to authenticated;
grant execute on function api.rooms_view(uuid) to authenticated;
grant execute on function api.room_read(uuid) to authenticated;
-- The process notices to clients (parity AT-058; D55): the firm's acceptance of the risk of WhatsApp Web, read with the
-- number and given by who manages the firm; the notices of a case read on its page; written and sent by the worker.
grant select on msg.web_risks to authenticated;
grant execute on function api.web_risk_accept(boolean) to authenticated;
grant execute on function api.case_notices(uuid) to authenticated;
grant execute on function
  worker.client_notice_target(uuid),
  worker.client_notice_write(uuid, jsonb, timestamptz),
  worker.reconcile_client_notice()
to app_worker;
-- Stopping the process notices: the client on their link (through the app's server, as every link write), a person of
-- the firm the client asked.
grant execute on function api.notices_stop(uuid, uuid, boolean) to authenticated;
grant execute on function api.link_notices(text, boolean) to app_server;
-- The attendant and the colleagues outside the firm (parity AT-025, AT-028, AT-057): read by the firm, set up by who
-- manages it or a sócio.
grant select on msg.settings, msg.colleagues, msg.colleague_areas, msg.referrals to authenticated;
grant execute on function api.attendant_view() to authenticated;
-- The people referred to a colleague in a month, the list the Funil's line opens (D37, parity MK-080).
grant execute on function api.referrals_month(date) to authenticated;
grant execute on function api.attendant_save(text) to authenticated;
grant execute on function api.colleague_save(uuid, text, text, text, text, text, text, text[], boolean) to authenticated;
grant execute on function api.colleague_remove(uuid) to authenticated;
-- How each lawyer meets clients (parity AT-032, AT-057).
grant select on work.meeting_settings, work.meeting_hours to authenticated;
grant execute on function api.meeting_hours_view() to authenticated;
grant execute on function api.meeting_hours_save(uuid, jsonb) to authenticated;
-- The meetings with clients and the cases stopped until one (parity AT-032).
grant select on work.client_meetings, cases.case_pauses to authenticated;
grant execute on function api.case_meetings(uuid) to authenticated;
grant execute on function api.meeting_decide(uuid, text) to authenticated;
grant execute on function
  worker.meeting_word_target(uuid, text),
  worker.meeting_word_write(uuid, text, text, text),
  worker.reconcile_meeting_reminder(),
  worker.reconcile_meeting_word()
to app_worker;
-- The firm's own words of OneJur's messages (parity AT-026).
grant select on msg.platform_messages, msg.firm_messages to authenticated;
grant execute on function api.firm_messages_view() to authenticated;
grant execute on function api.firm_message_save(text, text) to authenticated;
-- The browser's notices (parity AT-054): a person's own devices, the worker's sending.
grant select on core.push_devices to authenticated;
grant execute on function api.push_device_save(text, text, text, text) to authenticated;
grant execute on function api.push_device_remove(text) to authenticated;
grant execute on function worker.push_target(text), worker.push_settled(uuid, text), worker.reconcile_push() to app_worker;
-- A person's data received or erased at their request (parity CA-098; D10).
grant execute on function api.person_erase(uuid) to authenticated;
grant execute on function api.person_export(uuid) to authenticated;
grant select on ops.erasures to authenticated;
-- The client's link written by OneJur on the WhatsApp (parity AT-047).
grant execute on function
  worker.client_link_target(uuid),
  worker.client_link_write(uuid, jsonb, text),
  worker.reconcile_client_link()
to app_worker;
-- The signing links written by OneJur on the WhatsApp (parity AT-041).
grant select on msg.signature_tells to authenticated;
grant execute on function
  worker.signature_link_target(uuid),
  worker.signature_link_write(uuid, jsonb),
  worker.reconcile_signature_link()
to app_worker;
-- The documents a client sends on the WhatsApp, kept and joined to the case, and the next one asked (AT-012, AT-034,
-- AT-040).
grant execute on function
  worker.media_target(uuid),
  worker.media_reserve(uuid, bigint, text, text),
  worker.media_stored(uuid, uuid),
  worker.media_gone(uuid),
  worker.reconcile_fetch_media(),
  worker.paper_ask_target(uuid, uuid),
  worker.paper_ask_write(uuid, text, uuid),
  worker.reconcile_paper_ask()
to app_worker;
-- The check of a client's data in the conversation (AT-042).
grant execute on function worker.data_check_target(uuid), worker.data_check_apply(uuid, jsonb), worker.reconcile_data_check() to app_worker;
-- The attendant's test phone (AT-038).
grant select on msg.attendant_tests to authenticated;
grant execute on function api.attendant_test_say(uuid, text, uuid) to authenticated;
grant execute on function worker.attendant_test_target(uuid), worker.attendant_test_done(uuid, text, jsonb, jsonb, text),
  worker.reconcile_attendant_test() to app_worker;
grant execute on function api.attendant_test_cases() to authenticated;
-- The register of authorizations (D35; AT-067), read by the firm under its isolation.
grant select on msg.authorizations to authenticated;
-- The suggested answer (AT-037).
grant select on msg.suggestions to authenticated;
grant execute on function api.conversation_suggest(uuid) to authenticated;
grant execute on function worker.suggest_target(uuid), worker.suggest_done(uuid, text, boolean, text),
  worker.reconcile_suggest() to app_worker;
-- The message for later (AT-050).
grant select on msg.scheduled_messages to authenticated;
grant execute on function api.message_schedule(uuid, text, timestamptz), api.message_schedule_end(uuid) to authenticated;
grant execute on function worker.scheduled_send(uuid), worker.reconcile_send_scheduled() to app_worker;
-- The questions about the client's account in the conversation (AT-043).
grant execute on function worker.question_target(uuid), worker.question_write(uuid, text, uuid), worker.reconcile_question()
  to app_worker;
-- The client's waits (AT-052): read by the firm's people; written only by the rules of the triggers.
grant select on msg.waits to authenticated;
grant execute on function worker.wait_window(uuid), worker.reconcile_wait_window() to app_worker;
-- WhatsApp Web through the platform's OpenWA (the user, 2026-12-15): who manages the firm account begins and stops a
-- linking by QR; the worker, the only one that speaks to OpenWA, writes how each linking goes, applies what a session
-- delivers, ends the sessions no number uses, watches whether each number answers, and sends the lines of the bell that
-- cannot wait to the people's own WhatsApp from OneJur's number.
grant execute on function api.web_link_begin(boolean), api.web_link_cancel(uuid) to authenticated;
grant execute on function
  worker.openwa_deliver(jsonb),
  worker.web_link_target(uuid),
  worker.reconcile_web_link(),
  worker.web_link_progress(uuid, text, text),
  worker.web_link_linked(uuid, text),
  worker.web_link_ended(uuid, text, text),
  worker.web_unlink_due(text),
  worker.web_unlinked(text),
  worker.reconcile_web_unlink(),
  worker.web_watch_targets(),
  worker.web_watch_saved(text, uuid, text),
  worker.team_whatsapp_claim(bigint),
  worker.team_whatsapp_sent(bigint, text, text),
  worker.reconcile_team_whatsapp()
to app_worker;
