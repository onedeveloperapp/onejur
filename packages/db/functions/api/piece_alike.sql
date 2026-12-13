-- The firm's pieces most like a piece's current version, in its other cases (parity IA-035): the latest version of each,
-- compared by the signature the rule @onejur/rules/peca keeps of every text (MinHash of five words: the share of equal
-- slots estimates how alike two texts are); at most three, from 30%, said without deciding anything. For a person of
-- the firm at aal2.
create or replace function api.piece_alike(p_piece uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select p.id, p.org_id, p.case_id, v.reading -> 'signature' as signature
    from lawsuits.pieces p
    join lawsuits.piece_versions v on v.piece_id = p.id and v.number = p.version
    where p.id = p_piece and p.org_id = private.firm() and auth.uid() is not null and private.aal_ok()
      and jsonb_typeof(v.reading -> 'signature') = 'array'
  ),
  others as (
    select o.id, o.case_id, c.number, ov.reading -> 'signature' as signature
    from mine m
    join lawsuits.pieces o on o.org_id = m.org_id and o.case_id <> m.case_id and o.version > 0
    join lawsuits.piece_versions ov on ov.piece_id = o.id and ov.number = o.version
    join cases.cases c on c.id = o.case_id
    where jsonb_typeof(ov.reading -> 'signature') = 'array'
  ),
  scored as (
    select x.id, x.case_id, x.number,
           (select count(*) from jsonb_array_elements(m.signature) with ordinality a (v, i)
            join jsonb_array_elements(x.signature) with ordinality b (w, j) on a.i = b.j and a.v = b.w)::numeric
             / greatest(jsonb_array_length(m.signature), 1) as share
    from mine m cross join others x
  )
  select coalesce(jsonb_agg(jsonb_build_object('piece', s.id, 'case_id', s.case_id, 'case_number', s.number,
                                               'percent', round(s.share * 100)::int)
                            order by s.share desc), '[]'::jsonb)
  from (select * from scored where share >= 0.3 order by share desc limit 3) s
$$;
