-- The lawsuits "Prazo de um caso" and "Audiência de um caso" are written for (parity TR-041): what the person typed is
-- the case's number or the lawsuit's (a part of its digits will do), searched in the request, never in the address;
-- the firm's filed lawsuits, at most eight, the newest case first. Only for who signs or looks after deadlines.
create or replace function api.agenda_lawsuits(p_query text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_digits text := regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g');
begin
  if auth.uid() is null or firm is null or not private.aal_ok()
     or private.firm_function() is null or private.firm_function() not in ('socio', 'advogado', 'controladoria') then
    return '[]'::jsonb;
  end if;
  if char_length(v_digits) = 0 or char_length(v_digits) > 20 then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', x.id, 'cnj', x.cnj, 'court', x.court, 'kind', x.kind, 'case_id', x.case_id,
      'case_number', x.number, 'is_test', x.is_test) order by x.number desc, x.id)
    from (
      select l.id, l.cnj, l.court, l.kind, l.case_id, c.number, c.is_test
      from lawsuits.lawsuits l
      join cases.cases c on c.id = l.case_id
      where l.org_id = firm and l.status = 'filed' and c.stage not in ('closed', 'refused')
        and ((char_length(v_digits) <= 7 and c.number = v_digits::int)
             or (char_length(v_digits) >= 4 and position(v_digits in l.cnj) > 0))
      order by c.number desc, l.id
      limit 8) x), '[]'::jsonb);
end
$$;
