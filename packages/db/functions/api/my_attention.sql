-- What waits for the person who reads (docs/PLANO.md 4.2): their firm's rows that are for them, for their function,
-- or for everyone, already showing, with what the kind needs (manages: the owner or an admin). The words come from the
-- domain's catalog by message_key; detail carries only ids and numbers.
create or replace function api.my_attention()
returns table (
  id bigint,
  kind text,
  grp text,
  icon text,
  message_key text,
  subject_type text,
  subject_id text,
  case_id uuid,
  since timestamptz,
  due_at timestamptz,
  late_at timestamptz,
  detail jsonb
)
language sql stable
as $$
  select a.id, a.kind, k.grp, k.icon, k.message_key, a.subject_type, a.subject_id, a.case_id, a.since, a.due_at,
         a.late_at, a.detail
  from ops.attention a
  join ref.attention_kinds k on k.kind = a.kind
  where a.shows_from <= now()
    and (a.for_user = (select auth.uid())
         or (a.for_user is null
             and (a.for_functions is null or (select private.firm_function()) = any (a.for_functions))))
    and (not 'manages' = any (k.needs) or (select private.firm_role()) in ('owner', 'admin'))
  order by coalesce(a.due_at, a.since), a.id
$$;
