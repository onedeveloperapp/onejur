-- A sócio or an advogado takes on the sources the library does not answer for in the version they read (parity IA-041):
-- exactly the ones its reading names as uncovered, confirmed as a list, on that version and its hash; the gate's
-- blocker of uncovered citations leaves the version, and who, when and which stay with it, on the case's timeline and in
-- the trail. A source written so that nobody can check it (no norm, no issuer, no year) is never taken on: the text is
-- what changes.
create or replace function api.piece_assume(p_piece uuid, p_version int, p_hash text, p_keys text[]) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.piece_writer();
  p lawsuits.pieces;
  v lawsuits.piece_versions;
  v_uncovered text[];
  v_gapped boolean;
begin
  select * into p from lawsuits.pieces x where x.id = p_piece and x.org_id = firm for update;
  if not found then
    raise exception 'piece_not_found' using errcode = 'P0002';
  end if;
  if p.status <> 'review' then
    raise exception 'piece_not_in_review' using errcode = '22023';
  end if;
  select * into v from lawsuits.piece_versions z where z.piece_id = p.id and z.number = p.version for update;
  if v.number is distinct from p_version or v.hash is distinct from p_hash then
    raise exception 'piece_version_changed' using errcode = '22023';
  end if;
  select coalesce(array_agg(c ->> 'key' order by c ->> 'key'), '{}'),
         coalesce(bool_or(c ->> 'gap' is not null), false)
  into v_uncovered, v_gapped
  from jsonb_array_elements(coalesce(v.reading -> 'citations', '[]'::jsonb)) c
  where not coalesce((c ->> 'covered')::boolean, false);
  if v_gapped then
    raise exception 'piece_source_unreadable' using errcode = '22023';
  end if;
  if cardinality(v_uncovered) = 0
     or (select array_agg(k order by k) from unnest(p_keys) k) is distinct from v_uncovered then
    raise exception 'piece_sources_changed' using errcode = '22023';
  end if;
  update lawsuits.piece_versions
  set assumed = jsonb_build_object('keys', to_jsonb(v_uncovered), 'by', auth.uid(), 'at', now()),
      reading = jsonb_set(reading, '{blockers}', coalesce((
        select jsonb_agg(b) from jsonb_array_elements_text(reading -> 'blockers') b
        where b <> 'uncovered_citations'), '[]'::jsonb))
  where piece_id = v.piece_id and number = v.number;
  perform private.record_audit('lawsuits.piece_sources_assumed', firm, 'piece', p.id::text,
    jsonb_build_object('version', v.number, 'sources', cardinality(v_uncovered)));
  perform private.record_event('case', p.case_id::text, firm, 'case.piece_sources_assumed',
    jsonb_build_object('version', v.number, 'sources', cardinality(v_uncovered)));
end
$$;
