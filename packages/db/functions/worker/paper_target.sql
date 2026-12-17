-- What the worker issues a paper of a case from (parity CA-047, IA-053): while it is being issued, the facts the model
-- fills (the claimant as the firm's record holds them, the firm's signers with their registrations at the bar, the
-- firm's name and its society's registration), the firm's own default model of the paper when it has one, the firm's
-- paper when its letterhead is ready and confirmed (else a blank sheet), and the case's number. Null for a paper that
-- is gone or no longer issuing.
create or replace function worker.paper_target(p_paper uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', x.org_id,
    'case_id', x.case_id,
    'case_number', c.number,
    'kind', x.kind,
    'model', x.model,
    'firm', jsonb_build_object(
      'name', f.name,
      'society', case when fp.society_number is not null
                      then jsonb_build_object('uf', fp.society_uf, 'number', fp.society_number) end),
    'letterhead', (select jsonb_build_object('bucket', lf.bucket, 'path', lf.path,
                     'first', l.paper -> 'first', 'rest', l.paper -> 'rest')
                   from core.firm_letterheads l
                   join docs.files lf on lf.id = l.paper_file_id and lf.state = 'stored'
                   where l.org_id = x.org_id and l.state = 'ready' and l.confirmed_at is not null),
    'grantor', jsonb_build_object(
      'name', pe.full_name,
      'cpf', pe.cpf,
      'nationality', pe.nationality,
      'maritalStatus', pe.marital_status,
      'profession', pe.profession,
      'birthDate', pe.birth_date,
      'email', pe.email,
      'phone', pe.phone,
      'address', case when pe.postal_code is not null and pe.street is not null and pe.city is not null
                           and pe.uf is not null
                      then jsonb_build_object('street', pe.street, 'number', pe.address_number,
                             'complement', pe.complement, 'district', pe.district, 'city', pe.city, 'uf', pe.uf,
                             'postalCode', pe.postal_code) end),
    -- The firm's own model of the paper, when it has a default one (parity IA-053): the case's module's first, then the
    -- general one. Without one the platform's general text is written for a power of attorney; a fee contract is only
    -- ever the firm's own.
    'firm_model', (select jsonb_build_object('id', m.id, 'name', m.name, 'body', m.body)
                   from docs.models m
                   where m.org_id = x.org_id and m.is_default
                     and m.document = case x.kind when 'fee_contract' then 'contrato' else 'procuracao' end
                     and (m.module_key is null or m.module_key = c.module_key)
                   order by m.module_key is null
                   limit 1),
    'attorneys', coalesce((
      select jsonb_agg(jsonb_build_object(
               'name', pr.display_name,
               'registrations', coalesce((select jsonb_agg(jsonb_build_object('uf', b.uf, 'number', b.number)
                                                  order by b.kind, b.uf)
                                           from core.bar_registrations b where b.user_id = s.user_id), '[]'::jsonb))
             order by s.chosen_at, s.user_id)
      from core.firm_signers s
      join core.profiles pr on pr.id = s.user_id
      where s.org_id = x.org_id), '[]'::jsonb)
  )
  from docs.case_papers x
  join cases.cases c on c.id = x.case_id
  join core.firms f on f.id = x.org_id
  left join core.firm_profile fp on fp.org_id = x.org_id
  join cases.parties pa on pa.id = x.party_id
  join core.people pe on pe.id = pa.person_id
  where x.id = p_paper and x.state = 'issuing'
$$;
