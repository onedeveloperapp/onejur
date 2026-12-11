-- Ends a lawyer's custody by the system's word (parity ID-059, ID-060): the PSC refused the authorization or moved its
-- address, the certificate is gone, the court refused the login, or nothing opens the seal any more. The lawyer is told
-- on the bell and gives it again. Answers ended, unchanged or not_found.
create or replace function worker.custody_end(p_org uuid, p_connection uuid, p_reason text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
begin
  if p_reason is null or p_reason not in ('psc_refused', 'psc_moved', 'certificate_missing', 'court_refused',
       'key_retired', 'key_lost', 'seal_broken') then
    raise exception 'reason_invalid' using errcode = '22023';
  end if;
  select * into c from core.connections x where x.id = p_connection and x.org_id = p_org;
  if c.id is null or c.custody is null then
    return 'not_found';
  end if;
  return private.custody_end(c.id, p_reason, null);
end
$$;
