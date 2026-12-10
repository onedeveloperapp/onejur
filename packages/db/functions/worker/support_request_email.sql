-- What the e-mail of a support request is written from (the renderer of core.support_request): the address of the
-- person it goes to, while they still manage the firm or are a sócio of it, the firm's name and the request's reason,
-- while the request is open. Nothing once it closed: the e-mail no longer has a question to ask.
create or replace function worker.support_request_email(p_request uuid, p_user uuid)
returns table (email text, firm_name text, reason text)
language sql stable security definer set search_path = ''
as $$
  select lower(u.email), f.name, r.reason
  from ops.support_requests r
  join core.firms f on f.id = r.org_id
  join core.memberships m on m.org_id = r.org_id and m.user_id = p_user
  join auth.users u on u.id = p_user
  where r.id = p_request and r.closed_at is null
    and (m.role in ('owner', 'admin') or m.firm_function = 'socio')
$$;
