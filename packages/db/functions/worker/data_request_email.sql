-- What the e-mail that answers a request without deleting the account says (the notice core.deletion_declined, whose
-- subject is the request): the person's address and the operator's words, while the account exists.
create or replace function worker.data_request_email(p_request uuid) returns table (email text, answer text)
language sql stable security definer set search_path = ''
as $$
  select u.email, q.answer
  from core.person_data_requests q join auth.users u on u.id = q.user_id
  where q.id = p_request and q.state = 'declined'
$$;
