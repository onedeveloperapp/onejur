-- The next lawsuit of a batch its runner files (parity TB-090): the first still reserved, under a new number of its
-- own; one the lawyer already confirmed at the court's summary goes back to the runner as it was. Null when the batch
-- is not this runner's, has nothing left, or waits for the lawyer's word on a held summary. The court's channel (MNI)
-- learns no screen.
create or replace function worker.screen_batch_next(p_batch uuid, p_claim int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b filing.batches;
  s filing.submissions;
  v_learning boolean;
begin
  select * into b from filing.batches x where x.id = p_batch for update;
  if not found or b.claims <> p_claim or b.status <> 'running' then
    return null;
  end if;
  select * into s from filing.submissions x where x.batch_id = b.id and x.state = 'reserved'
  order by x.created_at, x.id limit 1 for update;
  if not found or (s.held_at is not null and s.confirmed_at is null) then
    return null;
  end if;
  if s.confirmed_at is null then
    v_learning := b.way <> 'mni' and not exists (select 1 from ref.screen_maps m
                              where m.system_key = private.screen_key_of(b.system_key) and m.status = 'trusted');
    update filing.submissions set claims = claims + 1, learning = v_learning, updated_at = now()
    where id = s.id returning * into s;
  end if;
  return jsonb_build_object(
    'id', s.id, 'claim', s.claims, 'learning', s.learning, 'confirmed', s.confirmed_at is not null,
    'case_seq', (select c.number from cases.cases c join lawsuits.lawsuits l on l.case_id = c.id where l.id = s.lawsuit_id),
    'client', coalesce((select split_part(pe.full_name, ' ', 1) from lawsuits.claimants cl
                        join cases.parties pa on pa.id = cl.party_id join core.people pe on pe.id = pa.person_id
                        where cl.lawsuit_id = s.lawsuit_id order by cl.position limit 1), ''),
    'to_send', worker.screen_to_send(s.id),
    'resume', s.resume);
end
$$;
