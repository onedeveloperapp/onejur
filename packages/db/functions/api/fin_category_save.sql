-- Who configures the books writes a category of the firm's chart (FI-004): its kind, its name and the lines of the
-- report it goes to (the DRE's and the cash flow's). A new one, or one of the firm's; the kind of one already used
-- never changes. Answers the category. On the record.
create or replace function api.fin_category_save(p_id uuid, p_kind text, p_name text, p_dre text, p_dfc text)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure');
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_dre text := nullif(btrim(coalesce(p_dre, '')), '');
  v_dfc text := nullif(btrim(coalesce(p_dfc, '')), '');
  prior fin.categories;
  saved uuid;
begin
  if char_length(v_name) not between 2 and 80 then
    raise exception 'name' using errcode = '22023';
  end if;
  if p_kind is null or p_kind not in ('income', 'expense', 'client_money', 'partner_in', 'partner_out') then
    raise exception 'kind' using errcode = '22023';
  end if;
  if v_dre is not null and v_dre not in ('receita', 'deducao', 'custo', 'despesa', 'financeiro', 'fora') then
    raise exception 'dre_line' using errcode = '22023';
  end if;
  if v_dfc is not null and v_dfc not in ('operacional', 'investimento', 'financiamento', 'fora') then
    raise exception 'dfc_line' using errcode = '22023';
  end if;
  if p_id is null then
    insert into fin.categories (org_id, kind, name, dre_line, dfc_line, position)
    values (firm, p_kind, v_name, v_dre, v_dfc, 100)
    returning id into saved;
  else
    select * into prior from fin.categories c where c.id = p_id and c.org_id = firm for update;
    if not found then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if prior.kind <> p_kind and (
      exists (select 1 from fin.entries e where e.category_id = prior.id)
      or exists (select 1 from fin.bills b where b.category_id = prior.id)) then
      raise exception 'kind_in_use' using errcode = '22023';
    end if;
    update fin.categories set kind = p_kind, name = v_name, dre_line = v_dre, dfc_line = v_dfc, updated_at = now()
    where id = prior.id
    returning id into saved;
  end if;
  perform private.record_audit('fin.category_saved', firm, 'fin_category', saved::text,
    jsonb_build_object('new', p_id is null));
  return saved;
end
$$;
