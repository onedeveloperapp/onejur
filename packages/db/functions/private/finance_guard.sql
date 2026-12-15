-- The guard of every write of the books (FI-001; docs/paridade/financeiro.md, "Em toda linha"): a person of a firm,
-- never in a support visit, at aal2, at the level the act needs (operate: who enters and reconciles; configure: who
-- configures the books), with the books open unless the act opens them. Answers the firm; refuses with a code the
-- screens say: no_firm, in_visit, factor_due, not_allowed, books_closed.
create or replace function private.finance_guard(p_need text, p_opened boolean default true) returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  level text;
begin
  if auth.uid() is null or firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  level := private.finance_level();
  if (p_need = 'configure' and level <> 'configure')
     or (p_need = 'operate' and level not in ('operate', 'configure'))
     or (p_need = 'view' and level not in ('view', 'operate', 'configure'))
     or (p_need = 'costs' and level = 'none') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_opened and not exists (select 1 from fin.firm_settings s where s.org_id = firm and s.opened_on is not null) then
    raise exception 'books_closed' using errcode = '42501';
  end if;
  return firm;
end
$$;
