-- What reading a client's answer about their contact reads (parity TB-081): the answer's words, once, while not read.
create or replace function worker.contact_read_target(p_answer uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('answer', a.answer)
  from cases.answers a
  where a.id = p_answer and a.person_id is not null and a.answer is not null and a.read_at is null
$$;
