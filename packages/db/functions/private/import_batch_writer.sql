-- The batch of an import a person of the firm acts on (parity CA-086): of their firm, by a partner, a lawyer or who
-- runs the firm's deadlines (never the attendance, never in a support visit), at aal2. Returns the batch, locked.
create or replace function private.import_batch_writer(p_batch uuid) returns ops.import_batches
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  b ops.import_batches;
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if private.firm_function() is null or private.firm_function() not in ('socio', 'advogado', 'controladoria') then
    raise exception 'import_not_allowed' using errcode = '42501';
  end if;
  if p_batch is null then
    return null;
  end if;
  select * into b from ops.import_batches x where x.id = p_batch and x.org_id = v_firm for update;
  if not found then
    raise exception 'batch_not_found' using errcode = 'P0002';
  end if;
  return b;
end
$$;
