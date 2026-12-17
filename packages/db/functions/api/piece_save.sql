-- A lawyer writes a version of a piece by hand (parity IA-034): its text, read by the rule @onejur/rules/peca in the
-- command (the sources against the library, what is left to complete, the marks), with its hash. Only a piece waiting
-- for a lawyer. Given the version the lawyer began from, a newer one written meanwhile (by OneJur or a colleague) is
-- never written over: the save is refused with piece_version_changed (the review of 2026-12-17, biblioteca-20).
-- Returns the version.
drop function if exists api.piece_save(uuid, text, jsonb, text);
create or replace function api.piece_save(p_piece uuid, p_body text, p_reading jsonb, p_hash text,
                                          p_base int default null) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.piece_writer();
  p lawsuits.pieces;
  v_number int;
begin
  select * into p from lawsuits.pieces x where x.id = p_piece and x.org_id = firm for update;
  if not found then
    raise exception 'piece_not_found' using errcode = 'P0002';
  end if;
  if p.status <> 'review' then
    raise exception 'piece_not_in_review' using errcode = '22023';
  end if;
  if p_base is not null and p.version <> p_base then
    raise exception 'piece_version_changed' using errcode = '22023';
  end if;
  v_number := p.version + 1;
  insert into lawsuits.piece_versions (piece_id, org_id, number, body, author, reading, hash, created_by)
  values (p.id, firm, v_number, p_body, 'person', p_reading, p_hash, auth.uid());
  update lawsuits.pieces set version = v_number, updated_at = now() where id = p.id;
  -- The client checks the facts of the version that will go to court (IA-044).
  perform private.piece_facts_ask(p.id);
  perform private.record_audit('lawsuits.piece_saved', firm, 'piece', p.id::text,
    jsonb_build_object('version', v_number));
  return v_number;
end
$$;
