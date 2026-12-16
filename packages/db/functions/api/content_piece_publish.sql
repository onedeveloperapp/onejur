-- A person marks an approved piece as published (parity MK-046), with the post's link on the piece's network (until
-- OneJur publishes through the app at Meta). On the record.
create or replace function api.content_piece_publish(p_piece uuid, p_link text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.content_actor();
  p mkt.content_pieces;
  v_link text := btrim(coalesce(p_link, ''));
  v_host text;
begin
  select * into p from mkt.content_pieces x where x.id = p_piece and x.org_id = firm for update;
  if not found then
    raise exception 'piece_not_found' using errcode = 'P0002';
  end if;
  if p.status <> 'aguardando' then
    raise exception 'piece_not_approved' using errcode = '22023';
  end if;
  if char_length(v_link) > 500 or v_link ~ '[[:space:][:cntrl:]]' or v_link !~* '^https://' then
    raise exception 'link_invalid' using errcode = '22023';
  end if;
  v_host := lower(substring(v_link from '^https://([^/?#:]+)'));
  if v_host is null
     or (p.network = 'instagram' and v_host not in ('instagram.com', 'www.instagram.com'))
     or (p.network = 'linkedin' and v_host not in ('linkedin.com', 'www.linkedin.com')) then
    raise exception 'link_wrong_network' using errcode = '22023';
  end if;
  update mkt.content_pieces
  set status = 'publicado', published_link = v_link, published_at = now(), published_by = auth.uid(),
      updated_at = now()
  where id = p.id;
  perform private.record_audit('mkt.content_piece_published', firm, 'content_piece', p.id::text,
    jsonb_build_object('network', p.network, 'planned_on', p.planned_on));
  perform private.content_attention(firm);
end
$$;
