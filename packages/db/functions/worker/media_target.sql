-- A media a client sent, to fetch and keep (msg.fetch_media; parity AT-012): the number it came by, the vendor's id,
-- its declared type and name. Null once it was kept, gone or refused.
create or replace function worker.media_target(p_message uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', m.org_id, 'provider', n.provider, 'connection_id', n.connection_id,
                            'phone_number_id', n.phone_number_id, 'media', m.media, 'kind', m.kind)
  from msg.messages m join msg.numbers n on n.id = m.number_id
  where m.id = p_message and m.direction = 'in' and m.media is not null and m.media_file_id is null
    and coalesce(m.media_state, 'fetching') = 'fetching'
$$;
