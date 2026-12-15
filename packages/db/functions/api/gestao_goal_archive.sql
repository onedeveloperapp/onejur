-- Archives a closing goal with its reason, or brings an archived one back (parity TR-056), by who manages the goals at
-- aal2, never in a support visit. An archived goal leaves the lists in force and the control's card and stays in
-- "Arquivadas" with its reason; it is never deleted. On the record, never with the reason's words. Refusals:
-- not_allowed, goal_not_found, archived (archiving it again), not_archived (bringing back one in force), reason.
create or replace function api.gestao_goal_archive(p_goal uuid, p_archive boolean, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_reason text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
  g work.closing_goals;
begin
  if firm is null or not private.gestao_manages_goals() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into g from work.closing_goals x where x.id = p_goal and x.org_id = firm for update;
  if not found then
    raise exception 'goal_not_found' using errcode = 'P0002';
  end if;
  if coalesce(p_archive, true) then
    if g.archived_at is not null then
      raise exception 'archived' using errcode = '22023';
    end if;
    if v_reason is null or char_length(v_reason) not between 3 and 300 then
      raise exception 'reason' using errcode = '22023';
    end if;
    update work.closing_goals set archived_at = now(), archived_by = auth.uid(), archive_reason = v_reason,
      updated_by = auth.uid(), updated_at = now()
    where id = g.id;
    perform private.record_audit('work.closing_goal_archived', firm, 'closing_goal', g.id::text);
  else
    if g.archived_at is null then
      raise exception 'not_archived' using errcode = '22023';
    end if;
    update work.closing_goals set archived_at = null, archived_by = null, archive_reason = null,
      updated_by = auth.uid(), updated_at = now()
    where id = g.id;
    perform private.record_audit('work.closing_goal_restored', firm, 'closing_goal', g.id::text);
  end if;
end
$$;
