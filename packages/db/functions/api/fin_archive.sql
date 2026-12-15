-- Who configures the books archives an account, a category or a cost center with the reason (3 to 300 letters), or
-- brings it back with none (FI-004 to FI-006, FI-009): nothing of the books is deleted. The platform's transfer line
-- is never archived. On the record.
create or replace function api.fin_archive(p_what text, p_id uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure');
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  touched uuid;
begin
  if v_reason is not null and char_length(v_reason) not between 3 and 300 then
    raise exception 'reason' using errcode = '22023';
  end if;
  if p_what = 'account' then
    update fin.accounts
    set archived_at = case when v_reason is null then null else now() end, archived_reason = v_reason,
        updated_at = now()
    where id = p_id and org_id = firm
    returning id into touched;
  elsif p_what = 'category' then
    if exists (select 1 from fin.categories c where c.id = p_id and c.org_id = firm and c.kind = 'transfer') then
      raise exception 'transfer_line' using errcode = '22023';
    end if;
    update fin.categories
    set archived_at = case when v_reason is null then null else now() end, archived_reason = v_reason,
        archived_by = case when v_reason is null then null else auth.uid() end, updated_at = now()
    where id = p_id and org_id = firm
    returning id into touched;
  elsif p_what = 'cost_center' then
    update fin.cost_centers
    set archived_at = case when v_reason is null then null else now() end, archived_reason = v_reason
    where id = p_id and org_id = firm
    returning id into touched;
  else
    raise exception 'what' using errcode = '22023';
  end if;
  if touched is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('fin.' || p_what || case when v_reason is null then '_restored' else '_archived' end,
    firm, 'fin_' || p_what, touched::text, '{}'::jsonb);
end
$$;
