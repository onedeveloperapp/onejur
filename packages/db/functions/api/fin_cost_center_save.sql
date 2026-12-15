-- Who configures the books names a cost center (FI-005): a new one, or one of the firm's. Answers it. On the record.
create or replace function api.fin_cost_center_save(p_id uuid, p_name text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure');
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  saved uuid;
begin
  if char_length(v_name) not between 2 and 80 then
    raise exception 'name' using errcode = '22023';
  end if;
  if p_id is null then
    insert into fin.cost_centers (org_id, name) values (firm, v_name) returning id into saved;
  else
    update fin.cost_centers set name = v_name where id = p_id and org_id = firm returning id into saved;
    if saved is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  end if;
  perform private.record_audit('fin.cost_center_saved', firm, 'fin_cost_center', saved::text,
    jsonb_build_object('new', p_id is null));
  return saved;
end
$$;
