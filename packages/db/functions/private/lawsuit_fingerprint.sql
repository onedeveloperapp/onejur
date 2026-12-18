-- What a filing package is built for (parity TB-073): the lawsuit's court, kind, comarca and system (TB-A04), its
-- claimants, who signs it, its opposing parties and the petition issued for it. A package built for another fingerprint
-- is built again. The other opposing parties (0153) enter only when there are some, so a lawsuit with one keeps the
-- fingerprint it had.
create or replace function private.lawsuit_fingerprint(p_lawsuit uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select md5(concat_ws('|', l.court, l.kind, l.comarca, l.system, l.opponent_name, l.opponent_doc,
    nullif(l.other_opponents, '[]'::jsonb)::text,
    (select string_agg(c.party_id::text, ',' order by c.party_id) from lawsuits.claimants c where c.lawsuit_id = l.id),
    (select string_agg(w.user_id::text, ',' order by w.user_id) from lawsuits.lawyers w where w.lawsuit_id = l.id),
    (select p.file_id::text from lawsuits.pieces p where p.lawsuit_id = l.id and p.status = 'issued'
     order by p.issued_at desc limit 1),
    -- The lawyer's attachments kept, in their order and with their words (2026-12-17).
    (select string_agg(a.file_id::text || ':' || a.label, ',' order by a.position)
     from lawsuits.attachments a join docs.files f on f.id = a.file_id and f.state = 'stored'
     where a.lawsuit_id = l.id)))
  from lawsuits.lawsuits l where l.id = p_lawsuit
$$;
