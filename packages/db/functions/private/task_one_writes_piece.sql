-- Whether OneJur writes the piece of a deadline (parity TR-031; ONE's one_writes_piece_of): the deadline came from a
-- publication of the case, a kind of piece answers its act, and the platform asks OneJur for the pieces of a lawsuit in
-- course (the kind lawsuits.piece_request, F6, IA-047). While that work is not in the platform, a POP's step "OneJur
-- writes the piece" goes to who cares for the case, so no task waits as OneJur's for a piece nobody writes.
create or replace function private.task_one_writes_piece(p_deadline uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from ops.job_kinds k where k.kind = 'lawsuits.piece_request' and k.enabled)
    and exists (
      select 1 from lawsuits.deadlines d
      where d.id = p_deadline and d.publication_id is not null and d.act is not null
        and exists (select 1 from ref.piece_kinds k
                    where k.retired_at is null and (k.act_juizado = d.act or k.act_comum = d.act)))
$$;
