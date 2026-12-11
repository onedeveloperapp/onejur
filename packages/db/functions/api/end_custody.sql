-- Ends a lawyer's custody at once (parity ID-059, ID-060): by the lawyer it is of, a sócio, or who manages the firm
-- account. No second factor is asked: ending only takes a power away. Anyone else, or one of another firm, reads it as
-- not found. Returns ended or unchanged.
create or replace function api.end_custody(p_connection uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  me uuid := auth.uid();
  c core.connections;
begin
  if me is null or firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  select * into c from core.connections x where x.id = p_connection and x.org_id = firm for update;
  if c.id is null or c.custody is null
     or not (c.owner_id = me or private.firm_function() = 'socio' or private.firm_role() in ('owner', 'admin')) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return private.custody_end(c.id, case when c.owner_id = me then 'by_owner' else 'by_firm' end, me);
end
$$;
