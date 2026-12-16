-- What waits for the person who reads (docs/PLANO.md 4.2): their firm's rows that are for them, for their function,
-- or for everyone, already showing, with who the kind needs (manages: the owner or an admin; decides: who decides for the
-- firm, private.decides; both: either of them; books: who reads the firm's books, besides any other need, F10;
-- books_operate: who enters in them, F11; bar: who is registered at the OAB, F12) and the
-- page that answers it (place). The words come from the domain's catalog by message_key; detail
-- carries only ids and numbers. To who decides for the firm, the AI's answers waiting for another function come too,
-- as "Para conferir": shown, never counted (counts false; parity TR-004, TR-012, TR-014).
drop function if exists api.my_attention();
create or replace function api.my_attention()
returns table (
  id bigint,
  kind text,
  grp text,
  icon text,
  message_key text,
  place text,
  subject_type text,
  subject_id text,
  case_id uuid,
  since timestamptz,
  due_at timestamptz,
  late_at timestamptz,
  detail jsonb,
  counts boolean
)
language sql stable
as $$
  select x.* from (
    select a.id, a.kind, k.grp, k.icon, k.message_key, k.place, a.subject_type, a.subject_id, a.case_id, a.since,
           a.due_at, a.late_at, a.detail,
           coalesce(a.for_user = (select auth.uid())
                    or (a.for_user is null
                        and (a.for_functions is null or (select private.firm_function()) = any (a.for_functions))),
                    false) as counts
    from ops.attention a
    join ref.attention_kinds k on k.kind = a.kind
    where a.shows_from <= now()
      and (a.for_user = (select auth.uid())
           or (a.for_user is null
               and (a.for_functions is null or (select private.firm_function()) = any (a.for_functions)))
           or (a.kind = 'ai.approval_waiting' and a.for_user is null and (select private.decides())))
      and (not k.needs && array['manages', 'decides']
           or ('manages' = any (k.needs) and (select private.firm_role()) in ('owner', 'admin'))
           or ('decides' = any (k.needs) and (select private.decides())))
      and (not 'books' = any (k.needs) or (select private.finance_reads()))
      and (not 'books_operate' = any (k.needs) or (select private.finance_level()) in ('operate', 'configure'))
      and (not 'bar' = any (k.needs)
           or exists (select 1 from core.bar_registrations b where b.user_id = (select auth.uid())))
  ) x
  order by coalesce(x.due_at, x.since), x.id
$$;
