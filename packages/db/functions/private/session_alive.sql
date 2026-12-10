-- Whether the session the token names still exists, belongs to its person, is not past its end and the person is not
-- banned (docs/PLANO.md 4.3): a sign-out elsewhere, a ban or a removal is refused on the next request, even while the
-- token itself is still valid. In a support visit the session is the operator's, never one of the person visited: the
-- visit must be live, bound to that very session of an operator who still operates, and the operator's session alive
-- and not banned (parity OP-017). A definer: the session roles never read auth.
create or replace function private.session_alive() returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when current_setting('app.visit', true) = 'on' then exists (
      select 1
      from ops.support_visits v
      join ops.operators o on o.user_id = v.operator_id and o.removed_at is null
      join auth.sessions s on s.id = v.operator_session and s.user_id = v.operator_id
      join auth.users u on u.id = v.operator_id
      where v.id = nullif(current_setting('app.visit_id', true), '')::uuid
        and v.user_id = auth.uid()
        and v.operator_session = nullif(auth.jwt() ->> 'session_id', '')::uuid
        and v.ended_at is null
        and v.ends_at > now()
        and (s.not_after is null or s.not_after > now())
        and (u.banned_until is null or u.banned_until <= now())
    )
    else exists (
      select 1
      from auth.sessions s
      join auth.users u on u.id = s.user_id
      where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
        and s.user_id = auth.uid()
        and (s.not_after is null or s.not_after > now())
        and (u.banned_until is null or u.banned_until <= now())
    )
  end
$$;
