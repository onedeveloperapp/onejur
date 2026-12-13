-- The pieces of a case OneJur writes again because the account changed (parity IA-042): waiting for review, their
-- current version OneJur's with something to complete, written before the account's order last became ready, and not
-- yet written again for that change. A person's version is never written over. Returns how many it asked.
create or replace function private.piece_redo(p_case uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  o cases.account_order;
  r record;
  v_count int := 0;
begin
  select * into o from cases.account_order x where x.case_id = p_case;
  if not found or o.state <> 'ready' then
    return 0;
  end if;
  for r in
    select p.id, p.org_id from lawsuits.pieces p
    join lawsuits.piece_versions v on v.piece_id = p.id and v.number = p.version
    where p.case_id = p_case and p.status = 'review' and v.author = 'onejur'
      and v.reading -> 'blockers' ? 'to_complete' and v.created_at < o.state_since
      and p.redone_for is distinct from o.state_since
    for update of p
  loop
    update lawsuits.pieces
    set status = 'writing', redone_for = o.state_since, updated_at = now(),
        revise_note = 'Complete cada trecho marcado como COMPLETAR com o que o caso, o relato do cliente e as respostas dele dizem agora, sem mudar o resto do texto. Mantenha a marca só onde nada disso diz o que falta.'
    where id = r.id;
    perform private.attention_close('lawsuits.piece_review', r.org_id, 'piece', r.id::text);
    perform private.enqueue('lawsuits.piece_write', r.id::text, r.org_id);
    perform private.record_event('case', p_case::text, r.org_id, 'case.piece_redo', '{}'::jsonb);
    v_count := v_count + 1;
  end loop;
  return v_count;
end
$$;
