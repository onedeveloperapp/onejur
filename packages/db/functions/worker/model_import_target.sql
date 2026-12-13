-- What the work on a request for a model reads (parity IA-055): its state, its file (where, its type and pages, and
-- whether it is kept) with the most pages a PDF may have, the paragraphs and the rounds so far, what the firm sent it as, and the firm's record (its name,
-- CNPJ, registration of the society, its people's registrations at the bar, address, e-mail and telephone), which the
-- marking reads beside the document and the check takes as the firm's own. Null when the request is gone.
create or replace function worker.model_import_target(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', m.org_id, 'status', m.status, 'source', m.source, 'expected', m.expected, 'module_key', m.module_key,
    'paragraphs', m.paragraphs, 'rounds', m.rounds,
    'most_pages', coalesce((select (s.value #>> '{}')::int from ref.settings s where s.key = 'model_import_pages'), 30),
    'file', (select jsonb_build_object('bucket', f.bucket, 'path', f.path, 'mime', f.mime, 'state', f.state,
                                       'pages', f.pages, 'sha256', f.sha256)
             from docs.files f where f.id = m.file_id),
    'firm', jsonb_build_object(
      'name', fi.name,
      'cnpj', p.cnpj,
      'society', case when p.society_number is not null then 'OAB/' || p.society_uf || ' ' || p.society_number end,
      'lawyers', coalesce((
        select jsonb_agg(jsonb_build_object('name', pr.display_name, 'oab', 'OAB/' || b.uf || ' ' || b.number)
                         order by pr.display_name, b.uf)
        from core.memberships me
        join core.bar_registrations b on b.user_id = me.user_id
        join core.profiles pr on pr.id = me.user_id
        where me.org_id = m.org_id
      ), '[]'::jsonb),
      'address', case when p.street is not null then concat_ws(', ', p.street, p.number, p.complement, p.district,
                                                                 p.city || '/' || p.uf) end,
      'postalCode', p.postal_code, 'email', p.email, 'phone', p.phone))
  from docs.model_imports m
  join core.firms fi on fi.id = m.org_id
  left join core.firm_profile p on p.org_id = m.org_id
  where m.id = p_id
$$;
