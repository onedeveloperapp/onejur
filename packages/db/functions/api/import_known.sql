-- Which of some lawsuits' numbers the firm already has (parity CA-087: the same lawsuit is never opened twice): what
-- the screen asks before it shows what each line would do, a thousand numbers a call at most.
create or replace function api.import_known(p_cnjs text[])
returns text[]
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.import_batch_writer(null);
  if coalesce(cardinality(p_cnjs), 0) > 1000 then
    raise exception 'too_many' using errcode = '22023';
  end if;
  return coalesce((select array_agg(l.cnj order by l.cnj) from lawsuits.lawsuits l
                   where l.org_id = private.firm() and l.cnj = any (p_cnjs)), '{}'::text[]);
end
$$;
