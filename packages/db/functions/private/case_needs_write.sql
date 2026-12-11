-- What a case asks of its client, written (parity CA-037): the documents of the area's published script for the kind
-- of case, each of every claimant or of the case itself, essential or not; with no kind chosen (or a kind the script
-- no longer has), the identity and the proof of address of each claimant, both essential. Only what is missing is
-- written: a need already there keeps its state, and none is ever removed here. Called when the case opens and when a
-- claimant enters. Returns how many needs it wrote.
create or replace function private.case_needs_write(p_case uuid) returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases;
  v_docs jsonb;
  v_one int;
  v_all int := 0;
begin
  select * into c from cases.cases x where x.id = p_case;
  if not found then
    return 0;
  end if;
  if c.case_type is not null and c.area_script_id is not null then
    select t -> 'documentos' into v_docs
    from core.area_scripts s, jsonb_array_elements(s.script -> 'tipos') t
    where s.id = c.area_script_id and t ->> 'chave' = c.case_type
    limit 1;
  end if;
  if v_docs is null or jsonb_typeof(v_docs) <> 'array' then
    v_docs := '[{"chave": "identity", "tipo": "identity", "por": "pessoa", "essencial": true},
                {"chave": "address_proof", "tipo": "address_proof", "por": "pessoa", "essencial": true}]'::jsonb;
  end if;

  insert into cases.needs (org_id, case_id, party_id, key, name, kind, essential)
  select c.org_id, c.id, x.id, d ->> 'chave',
         case when char_length(btrim(coalesce(d ->> 'nome', ''))) >= 2 then left(btrim(d ->> 'nome'), 120) end,
         d ->> 'tipo', coalesce((d ->> 'essencial')::boolean, true)
  from jsonb_array_elements(v_docs) d
  join cases.parties x on x.case_id = c.id and x.role = 'author'
  where coalesce(d ->> 'por', 'pessoa') = 'pessoa'
  on conflict do nothing;
  get diagnostics v_one = row_count;
  v_all := v_one;

  insert into cases.needs (org_id, case_id, party_id, key, name, kind, essential)
  select c.org_id, c.id, null, d ->> 'chave',
         case when char_length(btrim(coalesce(d ->> 'nome', ''))) >= 2 then left(btrim(d ->> 'nome'), 120) end,
         d ->> 'tipo', coalesce((d ->> 'essencial')::boolean, true)
  from jsonb_array_elements(v_docs) d
  where d ->> 'por' = 'caso'
  on conflict do nothing;
  get diagnostics v_one = row_count;
  return v_all + v_one;
end
$$;
