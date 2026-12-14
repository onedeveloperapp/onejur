-- What showing the ways after a decision reads (parity TB-068): the latest sentence or judgment of appeal kept of a
-- lawsuit with no ways shown yet, the lawsuit's kind, whether a claimant has free justice, what was asked and granted.
create or replace function worker.paths_target(p_lawsuit uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', l.org_id, 'fact', f.id, 'stage', f.kind, 'kind', coalesce(l.kind, 'juizado'),
    'result', f.result, 'granted', f.cents,
    'asked', (select nullif(sum(c.claim_cents), 0) from lawsuits.claimants c where c.lawsuit_id = l.id),
    'free_justice', exists (select 1 from lawsuits.claimants c where c.lawsuit_id = l.id and c.free_justice))
  from lawsuits.lawsuits l
  join lateral (select x.* from lawsuits.facts x where x.lawsuit_id = l.id and x.kind in ('sentenca', 'acordao')
                and x.status = 'kept' order by x.created_at desc limit 1) f on true
  where l.id = p_lawsuit and not exists (select 1 from lawsuits.judgment_paths p where p.fact_id = f.id)
$$;
