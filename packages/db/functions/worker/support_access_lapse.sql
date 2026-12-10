-- The support's access reached its end with nobody ending it (core.support_access_lapse, keyed by the authorization):
-- the row closes at its own end, with no one as who ended it, and the support's card moves by the table's mark.
-- Early (the end moved later is a new authorization, never this one), it waits for its end again. Answers what it did.
create or replace function worker.support_access_lapse(p_id uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a core.support_authorizations;
begin
  select * into a from core.support_authorizations x where x.id = p_id for update;
  if not found or a.ended_at is not null then
    return 'nothing';
  end if;
  if a.ends_at > now() then
    perform private.enqueue('core.support_access_lapse', a.id::text, a.org_id, '{}'::jsonb, a.ends_at);
    return 'not_due';
  end if;
  update core.support_authorizations set ended_at = a.ends_at where id = a.id;
  perform private.record_audit('support.access_lapsed', a.org_id, 'support_authorization', a.id::text, '{}'::jsonb);
  return 'lapsed';
end
$$;
