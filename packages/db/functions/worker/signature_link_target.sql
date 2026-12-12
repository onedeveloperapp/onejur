-- The signing links of a case OneJur would write on the WhatsApp (msg.signature_link; parity AT-041).
create or replace function worker.signature_link_target(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'items', coalesce((select jsonb_agg(jsonb_build_object('envelope_id', o.envelope_id, 'party_id', o.party_id,
                                                           'kind', o.kind, 'url', o.url, 'first_name', o.first_name))
                       from private.signature_links_owed(c.id) o), '[]'::jsonb))
  from cases.cases c where c.id = p_case
$$;
