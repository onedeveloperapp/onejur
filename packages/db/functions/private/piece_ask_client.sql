-- What a version of OneJur's leaves to complete, asked of the client (parity IA-043): each gap with words of its own, at
-- most five, as a new round of the account's questions, on the link and in the conversation of whoever of the case
-- wrote in the last 24 hours. Once per version; never while the client owes another answer, nor past the account's
-- ninth round. Returns how many it asked.
create or replace function private.piece_ask_client(p_piece uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.pieces;
  v lawsuits.piece_versions;
  v_round int;
  v_count int := 0;
  g jsonb;
begin
  select * into p from lawsuits.pieces x where x.id = p_piece and x.status = 'review' for update;
  if not found or p.asked_version is not distinct from p.version then
    return 0;
  end if;
  select * into v from lawsuits.piece_versions z where z.piece_id = p.id and z.number = p.version;
  if v.author <> 'onejur' or not (v.reading -> 'blockers' ? 'to_complete')
     or exists (select 1 from cases.answers a where a.case_id = p.case_id and a.answer is null)
     or not exists (select 1 from cases.accounts a where a.case_id = p.case_id) then
    return 0;
  end if;
  select coalesce(max(a.round), 0) + 1 into v_round from cases.answers a where a.case_id = p.case_id;
  if v_round > 9 then
    return 0;
  end if;
  for g in select x from jsonb_array_elements(coalesce(v.reading -> 'gaps', '[]'::jsonb)) x
           where char_length(btrim(coalesce(x ->> 'label', ''))) >= 3 limit 5 loop
    v_count := v_count + 1;
    insert into cases.answers (org_id, case_id, round, code, question)
    values (p.org_id, p.case_id, v_round, 'peca_' || v_count,
            left('Para a sua ação, falta saber: ' || btrim(g ->> 'label') || '.', 400))
    on conflict (case_id, round, code) do nothing;
  end loop;
  update lawsuits.pieces set asked_version = p.version where id = p.id;
  if v_count > 0 then
    perform private.record_event('case', p.case_id::text, p.org_id, 'case.piece_asked_client',
      jsonb_build_object('questions', v_count));
    perform private.enqueue('msg.client_notice', p.case_id::text, p.org_id, '{}'::jsonb, now());
    perform private.enqueue('msg.question', c.id::text, p.org_id, '{}'::jsonb, now() + interval '5 seconds')
    from msg.conversations c
    where c.org_id = p.org_id and c.last_inbound_at > now() - interval '24 hours'
      and c.person_id in (select x.person_id from cases.parties x where x.case_id = p.case_id);
    perform private.enqueue('cases.state', p.case_id::text, p.org_id);
  end if;
  return v_count;
end
$$;
