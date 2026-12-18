-- The cases of a firm and the people they are for (docs/PLANO.md F3): a person of the firm reads them under their
-- policies through the definer reads of api; nobody writes a table: every write is a command of api or a function of
-- the worker, and the worker reads a case's facts and stores its state.
grant select on cases.cases, cases.parties, cases.case_state to authenticated;
grant select on core.people to authenticated;
grant execute on function api.case_choices() to authenticated;
grant execute on function api.open_case(uuid, jsonb, jsonb, text) to authenticated;
grant execute on function api.cases_list(text, uuid, text, text, int, int, jsonb) to authenticated;
grant execute on function api.cases_counts(uuid, text, jsonb) to authenticated;
grant execute on function api.case_types(uuid) to authenticated;
grant execute on function api.case_timeline(uuid, bigint, int) to authenticated;
grant execute on function api.people_list(text, text, int, int) to authenticated;
grant execute on function api.people_counts() to authenticated;
grant execute on function api.people_numbers(uuid) to authenticated;
grant execute on function api.person_page(uuid) to authenticated;
grant execute on function api.search_everything(text) to authenticated;
grant execute on function api.save_person(jsonb, jsonb) to authenticated;
grant execute on function api.set_person_marketing(uuid, boolean, text) to authenticated;
grant execute on function api.case_top(uuid) to authenticated;
grant execute on function
  worker.case_facts(uuid),
  worker.case_state_save(uuid, jsonb, bigint),
  worker.reconcile_case_state()
to app_worker;
-- The client's link (parity CA-063): made, sent and ended by a person of the firm; the page by token is read by the
-- app's server role, which never holds a session.
grant execute on function api.client_link_make(uuid) to authenticated;
grant execute on function api.client_link_sent(uuid, text) to authenticated;
grant execute on function api.client_link_end_now(uuid) to authenticated;
grant execute on function api.link_view(text, boolean) to app_server;
grant execute on function api.link_marketing(text, boolean) to app_server;
-- What the case asks of its client and the documents that answer it (parity CA-036 to CA-040, CA-071): read by a
-- person of the firm through the card's definer read and under the policies; sent by the client through the link's
-- commands, held by the app's server role; decided by a person, or by OneJur in the worker's check.
grant select on cases.needs, docs.case_documents to authenticated;
grant execute on function api.case_documents(uuid) to authenticated;
grant execute on function api.case_document_decide(uuid, boolean, text) to authenticated;
grant execute on function
  api.link_upload_reserve(text, uuid, text, text, bigint),
  api.link_upload_finish(text, uuid),
  api.link_not_have(text, uuid)
to app_server;
grant execute on function
  worker.case_document_target(uuid),
  worker.case_document_checked(uuid, text, uuid, uuid, text, jsonb),
  worker.case_document_decided(uuid),
  worker.reconcile_case_document_decided(),
  worker.reconcile_case_document_check()
to app_worker;
-- The papers a client signs and what OneJur issues (parity CA-047, CA-058, CA-059): read by a person of the firm
-- through the card's definer read and under the policies; written only by the worker (the advance and the issue) and
-- by a person's retry or cancel; checked by anybody through the app's server role.
grant select on docs.case_papers, docs.issued_documents to authenticated;
grant execute on function api.case_papers(uuid) to authenticated;
grant execute on function api.paper_retry(uuid) to authenticated;
grant execute on function api.paper_cancel(uuid, text) to authenticated;
grant execute on function api.verify_document(text) to app_server;
grant execute on function
  worker.case_advance(uuid),
  worker.paper_target(uuid),
  worker.paper_model_used(uuid, text),
  worker.paper_reserve(uuid, bigint),
  worker.paper_issued(uuid, uuid, text, text),
  worker.paper_not_issued(uuid, text[], text),
  worker.reconcile_case_advance(),
  worker.reconcile_paper_issue()
to app_worker;
-- The client's signature on the papers (parity CA-049, CA-050, CA-054, CA-072): the requests read by a person of the
-- firm through the card's definer read and under the policies; asked, cancelled and read again by a person; opened,
-- read and kept by the worker. The signature platform's stand-in is no session's: its page goes through the app's
-- server role, which serves it only outside production, and the worker plays the vendor's side.
grant select on docs.signature_envelopes to authenticated;
grant execute on function
  api.firm_signature_setup(),
  api.signature_send(uuid),
  api.signature_cancel(uuid, text),
  api.signature_refresh(uuid),
  api.signature_account_ready()
to authenticated;
grant execute on function api.simulator_view(text), api.simulator_answer(text, int, text) to app_server;
-- The webhooks of ZapSign and D4Sign come with no session: the route reads the hash of the connection's secret, checks
-- the delivery's in constant time, and only then asks the envelope read again.
grant execute on function api.signature_hook_target(text, uuid), api.signature_hook(text, uuid) to app_server;
grant execute on function
  worker.signature_target(uuid),
  worker.signature_attempt(uuid),
  worker.signature_attempt_back(uuid),
  worker.signature_opened(uuid, text, text[]),
  worker.signature_not_opened(uuid, text, text),
  worker.signature_synced(uuid, text, text[]),
  worker.signature_reserve_signed(uuid, bigint),
  worker.signature_signed(uuid, uuid),
  worker.signature_provider_told(uuid),
  worker.reconcile_signature_open(),
  worker.reconcile_signature_sync(),
  worker.reconcile_signature_cancel(),
  worker.simulator_create(uuid, text, text, text[], bytea),
  worker.simulator_read(text),
  worker.simulator_pdf(text),
  worker.simulator_cancel(text)
to app_worker;
-- The import of a portfolio (parity CA-086 to CA-091): read and written by a person of the firm through the commands
-- of api; the lawsuits it opens are read under their policies; a batch never written is forgotten by the worker.
grant select on lawsuits.lawsuits to authenticated;
grant execute on function api.import_view() to authenticated;
grant execute on function api.import_known(text[]) to authenticated;
grant execute on function api.import_start(text, text, int) to authenticated;
grant execute on function api.import_add(uuid, jsonb) to authenticated;
grant execute on function api.import_commit(uuid) to authenticated;
grant execute on function api.import_revert(uuid) to authenticated;
grant execute on function api.import_discard(uuid) to authenticated;
grant execute on function api.import_lines(uuid) to authenticated;
grant execute on function worker.import_expire(uuid), worker.reconcile_import_expire() to app_worker;
-- The client's account (parity CA-030 to CA-032, CA-073): sent by the client through the link's commands, held by the
-- app's server role; written or sent by a person of the firm; transcribed and put in order by the worker.
grant select on cases.accounts, cases.account_order, cases.answers to authenticated;
grant execute on function api.link_account_write(text, text) to app_server;
grant execute on function api.link_account_reserve(text, text, text, bigint) to app_server;
grant execute on function api.link_account_finish(text, uuid) to app_server;
grant execute on function api.link_order_answer(text, text, text) to app_server;
grant execute on function api.account_write(uuid, text) to authenticated;
grant execute on function api.account_audio_reserve(uuid, text, text, bigint) to authenticated;
grant execute on function api.account_audio_finish(uuid) to authenticated;
grant execute on function api.case_upload_reserve(uuid, text, text, bigint) to authenticated;
grant execute on function api.case_upload_finish(uuid) to authenticated;
grant execute on function api.case_accounts(uuid) to authenticated;
grant execute on function api.order_decide(uuid, text, text) to authenticated;
grant execute on function
  worker.account_transcribe_target(uuid),
  worker.account_transcribed(uuid, text, uuid, text, text),
  worker.account_order_target(uuid),
  worker.account_ordered(uuid, text, uuid, uuid, text, jsonb),
  worker.account_order_decided(uuid),
  worker.reconcile_account_transcribe(),
  worker.reconcile_account_order(),
  worker.reconcile_account_decided()
to app_worker;
-- What the account lacks (parity CA-032): answered by the client through the link, or by a person of the firm for them;
-- a sócio or an advogado goes on without the answers.
grant execute on function api.link_answer(text, uuid, text) to app_server;
grant execute on function api.answer_for_client(uuid, uuid, text) to authenticated;
grant execute on function api.account_go_on(uuid) to authenticated;
-- The planned lawsuit (TB-016): read and edited through api; planned by the worker, which the net enqueues again.
grant select on lawsuits.claimants, lawsuits.lawyers to authenticated;
grant select on ref.minimum_wages, ref.comarcas to authenticated, operator, app_server, app_worker;
grant execute on function api.case_lawsuits(uuid), api.lawsuit_save(uuid, jsonb) to authenticated;
grant execute on function worker.lawsuit_plan_target(uuid), worker.lawsuit_plan_save(uuid, jsonb),
  worker.reconcile_lawsuit_plan() to app_worker;
-- The piece of a planned lawsuit (IA-032 to IA-039): read and acted on through api; written and issued by the worker.
grant select on lawsuits.pieces, lawsuits.piece_versions, lawsuits.attachments to authenticated;
grant execute on function api.case_pieces(uuid), api.piece_request(uuid), api.piece_revise(uuid, text),
  api.piece_save(uuid, text, jsonb, text, int), api.piece_approve(uuid, int, text), api.piece_library_keys(uuid)
  to authenticated;
grant execute on function worker.piece_target(uuid), worker.piece_written(uuid, text, text, jsonb, jsonb, text, uuid,
  text), worker.piece_issue_target(uuid), worker.piece_reserve(uuid, bigint), worker.piece_issued(uuid, uuid, text[]),
  worker.reconcile_piece() to app_worker;
grant execute on function api.piece_alike(uuid) to authenticated;
grant execute on function api.piece_assume(uuid, int, text, text[]) to authenticated;
-- The facts of the petition the client checks (IA-044).
grant select on lawsuits.piece_facts to authenticated;
grant execute on function api.piece_facts_waive(uuid, text) to authenticated;
grant execute on function api.link_piece_facts_answer(text, text, text) to app_server;
grant execute on function worker.piece_facts_target(uuid), worker.piece_facts_written(uuid, int, text, uuid, text)
  to app_worker;
grant execute on function api.piece_discard(uuid, text), api.piece_reopen(uuid) to authenticated;
-- The petition a lawyer sends ready (2026-12-17).
grant execute on function api.piece_send_reserve(uuid, text, text, bigint), api.piece_send_finish(uuid, uuid)
  to authenticated;
-- The proofs and documents a lawyer attaches to a lawsuit (2026-12-17).
grant execute on function api.attachment_reserve(uuid, text, text, bigint), api.attachment_finish(uuid, uuid, text),
  api.attachment_remove(uuid) to authenticated;
grant execute on function worker.piece_receive_target(uuid), worker.piece_received(uuid, uuid, uuid, text) to app_worker;
-- The contact a court's screen asks, read from the client's answer (TB-081).
grant execute on function worker.contact_read_target(uuid), worker.contact_read_save(uuid, text, text, text),
  worker.reconcile_contact_read() to app_worker;
