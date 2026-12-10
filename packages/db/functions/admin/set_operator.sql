-- Another operator gives the operator role to an account, or takes it away (parity OP-001; D4), at aal2, with a note
-- of 8 to 500 characters on the record: never to or from themself, so the set of operators never empties through
-- the console (the first operator, and the way back if it ever did, is SQL run as postgres); given only to an account
-- with no firm, since an operator belongs to none. Taking it away ends what the role opened: the console refuses the
-- next request, and a support visit of that operator is no visit. Returns changed, or unchanged.
create or replace function admin.set_operator(p_user uuid, p_on boolean, p_note text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g'));
  live boolean;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(note) not between 8 and 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  if p_user is null or p_user = auth.uid() then
    raise exception 'act_self' using errcode = '42501';
  end if;
  if not exists (select 1 from core.profiles p where p.id = p_user) then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;
  live := exists (select 1 from ops.operators o where o.user_id = p_user and o.removed_at is null);
  if live = coalesce(p_on, false) then
    return 'unchanged';
  end if;
  if p_on then
    if exists (select 1 from core.memberships m where m.user_id = p_user) then
      raise exception 'operator_in_firm' using errcode = '42501';
    end if;
    insert into ops.operators (user_id, added_by, added_at, note)
    values (p_user, auth.uid(), now(), note)
    on conflict (user_id) do update
    set added_by = excluded.added_by, added_at = excluded.added_at, note = excluded.note, removed_at = null,
        removed_by = null;
    perform private.record_audit('admin.operator_given', null, 'person', p_user::text, jsonb_build_object('note', note));
  else
    update ops.operators set removed_at = now(), removed_by = auth.uid() where user_id = p_user;
    update ops.support_visits v set ended_at = greatest(v.started_at, least(now(), v.ends_at))
    where v.operator_id = p_user and v.ended_at is null;
    perform private.record_audit('admin.operator_taken', null, 'person', p_user::text, jsonb_build_object('note', note));
  end if;
  return 'changed';
end
$$;
