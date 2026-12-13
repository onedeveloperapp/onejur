-- A sócio or an advogado answers the questions of a request for a model (parity IA-055), at aal2 and never in a
-- support visit: the answers go with the round, and the marking runs again with them; a blank answer leaves that part
-- as the document wrote it. After the last round the marking makes the model with what it has.
create or replace function api.model_import_answer(p_id uuid, p_answers text[]) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  m docs.model_imports;
  v_last int;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if private.firm_function() is null or private.firm_function() not in ('socio', 'advogado') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into m from docs.model_imports x where x.id = p_id and x.org_id = firm for update;
  if not found then
    raise exception 'model_import_not_found' using errcode = 'P0002';
  end if;
  if m.status <> 'asking' then
    raise exception 'model_import_not_asking' using errcode = '22023';
  end if;
  v_last := jsonb_array_length(m.rounds) - 1;
  update docs.model_imports
  set rounds = jsonb_set(rounds, array[v_last::text, 'answers'],
        (select coalesce(jsonb_agg(left(btrim(coalesce(a, '')), 1000) order by n), '[]'::jsonb)
         from unnest(coalesce(p_answers, '{}'::text[])) with ordinality as t (a, n))),
      status = 'marking', updated_at = now()
  where id = p_id;
  perform private.enqueue('docs.model_import_mark', p_id::text, firm, '{}'::jsonb, now());
  perform private.model_import_told(p_id);
  perform private.record_audit('docs.model_import_answered', firm, 'model_import', p_id::text, '{}'::jsonb);
end
$$;
