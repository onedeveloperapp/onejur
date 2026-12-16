-- The predicate of mkt.peca_validacao (the hourly check of attention), from the Conteúdo's one source.
create or replace function private.attention_content_validation() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select d.org_id, d.subject_type, d.subject_id, null::uuid, d.for_user, null::timestamptz, d.due_at, d.late_at,
         d.detail, null::core.firm_function[]
  from private.content_due(null) d
  where d.kind = 'mkt.peca_validacao'
$$;
