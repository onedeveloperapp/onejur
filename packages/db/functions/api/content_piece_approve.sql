-- A lawyer approves a piece to be published (parity MK-045), at aal2: a partner or a lawyer of the firm at the OAB,
-- one the firm listed when it listed any; refused while the OAB's rule finds something, and unless the texts are the
-- very ones the lawyer read (their fingerprint). On the record with what was approved.
create or replace function api.content_piece_approve(p_piece uuid, p_hash text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.content_actor();
  p mkt.content_pieces;
  v_hash text;
begin
  if not private.content_may_approve(firm, auth.uid()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into p from mkt.content_pieces x where x.id = p_piece and x.org_id = firm for update;
  if not found then
    raise exception 'piece_not_found' using errcode = 'P0002';
  end if;
  if p.status <> 'em_validacao' then
    raise exception 'piece_not_waiting' using errcode = '22023';
  end if;
  if p.check_result is null or jsonb_typeof(p.check_result -> 'findings') is distinct from 'array' then
    raise exception 'piece_not_checked' using errcode = '22023';
  end if;
  if jsonb_array_length(p.check_result -> 'findings') > 0 then
    raise exception 'check_findings' using errcode = '22023';
  end if;
  v_hash := private.content_hash(p.hook, p.caption, p.slides);
  if p_hash is distinct from v_hash then
    raise exception 'piece_changed' using errcode = '40001';
  end if;
  update mkt.content_pieces
  set status = 'aguardando', approved_by = auth.uid(), approved_at = now(), approved_hash = v_hash,
      approved_art_version = p.art_version, updated_at = now()
  where id = p.id;
  perform private.record_audit('mkt.content_piece_approved', firm, 'content_piece', p.id::text,
    jsonb_strip_nulls(jsonb_build_object('hash', v_hash, 'art_version', p.art_version, 'art_state', p.art_state,
      'rule', p.check_result ->> 'version', 'network', p.network, 'planned_on', p.planned_on)));
  perform private.content_attention(firm);
end
$$;
