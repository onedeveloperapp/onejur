-- The revision of what a case's state is computed from (docs/PLANO.md 4.2): every topic of the case but its own top,
-- the counter plus the log not folded yet, so it never goes back. Writing the state moves only the top, so a state
-- written from a revision is behind only when a fact moved after it.
create or replace function private.case_rev(p_case uuid) returns bigint
language sql stable security definer set search_path = ''
as $$
  select coalesce((select sum(cm.rev) from ops.case_marks cm where cm.case_id = p_case and cm.topic <> 'topo'), 0)
       + coalesce((select count(*) from ops.mark_log ml where ml.case_id = p_case and ml.case_topic <> 'topo'), 0)
$$;
