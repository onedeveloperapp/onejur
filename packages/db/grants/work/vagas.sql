-- The hiring (docs/PLANO.md F11; parity TR-067 to TR-073): the vacancies, their criteria and interviewers and the
-- candidates with their marks and comments, read under their policies (who sees the vacancy) by the invoker reads of
-- api; every write through the api commands below, the public page's by the app's server role only, and the reading
-- of a résumé and the copy of one sent in a conversation by the worker. The attendance's turn reaches the selection
-- through the private functions its own definers call (private.vacancies_open, candidate_from_conversation,
-- candidate_resume_from_conversation).
grant select on work.vacancies, work.vacancy_criteria, work.vacancy_interviewers, work.candidates,
  work.candidate_marks, work.candidate_comments to authenticated;
grant execute on function
  api.vacancies(),
  api.vacancy_candidates(uuid),
  api.candidate_detail(uuid),
  api.talent_bank(),
  api.hiring_choices(),
  api.hiring_seen(),
  api.vacancy_save(uuid, jsonb),
  api.vacancy_publish(uuid, text, jsonb),
  api.vacancy_close(uuid),
  api.hiring_file_reserve(text, text, bigint),
  api.candidate_add(uuid, jsonb, uuid),
  api.candidate_move(uuid, text),
  api.candidate_not_followed(uuid),
  api.candidate_mark_correct(uuid, text, text),
  api.candidate_comment(uuid, text),
  api.candidate_bank_leave(uuid)
  to authenticated;
grant execute on function
  api.vacancy_link_view(text),
  api.vacancy_apply_reserve(text, text, text, bigint),
  api.vacancy_apply(text, jsonb, uuid)
  to app_server;
-- The helpers the policies and the invoker reads call, as whoever reads.
grant execute on function
  private.manages_hiring(),
  private.sees_vacancy(uuid),
  private.sees_candidate(uuid),
  private.hiring_file_ok(uuid),
  private.vacancy_token(uuid)
  to authenticated;
grant execute on function
  worker.resume_read_target(uuid),
  worker.resume_read_save(uuid, uuid, jsonb, text),
  worker.reconcile_resume_read(),
  worker.resume_copy_reserve(uuid, uuid),
  worker.resume_copy_joined(uuid, uuid, uuid, text, bigint),
  worker.reconcile_resume_from_conversation()
  to app_worker;
-- The attendance's turn (the worker) puts who wrote about an open vacancy in its selection and the résumé they sent on
-- their card (TR-072); its own definers may call these too.
grant execute on function
  private.vacancies_open(uuid),
  private.candidate_from_conversation(uuid, uuid, uuid, text),
  private.candidate_resume_from_conversation(uuid, uuid)
  to app_worker;
