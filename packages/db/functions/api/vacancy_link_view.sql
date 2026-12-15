-- What a vacancy's public page shows (parity TR-068; docs/PLANO.md 4.3: one read, the token resolved once), read by the
-- app's server role, never a session: the firm's name, colour and logo (never the platform's), the vacancy's title,
-- what the person does and the bond it offers; nothing of who applied nor of the firm's people. A link that opens
-- nothing says none; a vacancy closed says so, in the firm's brand.
create or replace function api.vacancy_link_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  a core.access_links;
  v work.vacancies;
  v_firm jsonb;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{20,64}$' then
    return jsonb_build_object('state', 'none');
  end if;
  select * into a from core.access_links x
  where x.token_hash = sha256(convert_to(p_token, 'UTF8')) and x.purpose = 'vacancy';
  if not found then
    return jsonb_build_object('state', 'none');
  end if;
  select * into v from work.vacancies x where x.id::text = a.subject_id and x.org_id = a.org_id;
  if not found then
    return jsonb_build_object('state', 'none');
  end if;
  select jsonb_build_object(
           'name', f.name,
           'color', b.color,
           'logo', case when b.logo_file_id is not null and lf.state = 'stored'
                        then jsonb_build_object('bucket', lf.bucket, 'path', lf.path) end)
    into v_firm
  from core.firms f
  left join core.firm_brands b on b.org_id = f.id
  left join docs.files lf on lf.id = b.logo_file_id
  where f.id = v.org_id;
  if v.status <> 'open' or a.revoked_at is not null or (a.expires_at is not null and a.expires_at <= now())
     or v.link_id is distinct from a.id then
    return jsonb_build_object('state', 'closed', 'firm', v_firm);
  end if;
  return jsonb_build_object(
    'state', 'open',
    'firm', v_firm,
    'vacancy', jsonb_build_object('title', v.title, 'about', v.about, 'bond', v.bond));
end
$$;
