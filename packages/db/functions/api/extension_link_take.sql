-- The extension takes its link with the code the lawyer typed in its panel (parity TB-098): within ten minutes, once;
-- the token it now holds is kept as its SHA-256 alone, and a link the lawyer had before ends. Called by the app's server
-- for the extension. Returns who and which firm, or null for a code that is not one.
create or replace function api.extension_link_take(p_code_hash text, p_token_hash text, p_label text, p_version text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  e filing.extension_links;
begin
  if p_token_hash !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  select * into e from filing.extension_links x
  where x.code_hash = p_code_hash and x.linked_at is null and x.code_expires_at > now() for update;
  if not found or not exists (select 1 from core.memberships m where m.user_id = e.user_id and m.org_id = e.org_id
                              and m.firm_function in ('socio', 'advogado')) then
    return null;
  end if;
  update filing.extension_links set ended_at = now(), end_reason = 'replaced'
  where user_id = e.user_id and linked_at is not null and ended_at is null;
  update filing.extension_links set code_hash = null, code_expires_at = null, token_hash = p_token_hash,
    label = left(nullif(btrim(coalesce(p_label, '')), ''), 80),
    version = case when p_version ~ '^[0-9]{1,3}(\.[0-9]{1,3}){0,2}$' then p_version end,
    linked_at = now(), last_seen_at = now()
  where id = e.id;
  perform private.record_audit('filing.extension_linked', e.org_id, 'extension', e.id::text, '{}'::jsonb);
  return jsonb_build_object(
    'lawyer', (select p.display_name from core.profiles p where p.id = e.user_id),
    'firm', (select f.name from core.firms f where f.id = e.org_id));
end
$$;
