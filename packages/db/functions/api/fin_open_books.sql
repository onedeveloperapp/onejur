-- Opens the firm's books (FI-003; the books' own setup, never a step of the firm's): who decides for the firm, at aal2,
-- says the first day of the books, from five years back (finance.max_years_back) to today. The first time, the
-- platform's chart is copied into the firm's categories and a cost center is made for each area of the firm (FI-A02:
-- the module's area only where the firm has the module, as its areas already are), or one for the firm with no area.
-- While nothing was written in them, the first day may be said again. On the record.
create or replace function api.fin_open_books(p_first_day date) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure', false);
  knobs jsonb := coalesce((select private.knobs()) -> 'finance', '{}'::jsonb);
  years int := greatest(coalesce((knobs ->> 'max_years_back')::int, 5), 1);
  today date := private.brasilia_today();
  s fin.firm_settings;
  first_time boolean;
begin
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_first_day is null or p_first_day > today or p_first_day < (today - make_interval(years => years))::date then
    raise exception 'first_day' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('books:' || firm::text, 0));
  select * into s from fin.firm_settings where org_id = firm for update;
  first_time := s.opened_on is null;
  if not first_time then
    if exists (select 1 from fin.entries e where e.org_id = firm)
       or exists (select 1 from fin.statements x where x.org_id = firm) then
      raise exception 'has_entries' using errcode = '22023';
    end if;
    update fin.firm_settings set opened_on = p_first_day, updated_at = now() where org_id = firm;
    perform private.record_audit('fin.books_moved', firm, 'firm', firm::text,
      jsonb_build_object('first_day', p_first_day));
    return jsonb_build_object('ok', true, 'first', false);
  end if;
  insert into fin.firm_settings (org_id, opened_on, opened_at, opened_by)
  values (firm, p_first_day, now(), auth.uid())
  on conflict (org_id) do update set opened_on = excluded.opened_on, opened_at = excluded.opened_at,
    opened_by = excluded.opened_by, updated_at = now();
  insert into fin.categories (org_id, kind, name, code, dre_line, dfc_line, position)
  select firm, c.kind, c.name, c.code, c.dre_line, c.dfc_line, c.position
  from ref.finance_chart c
  on conflict (org_id, code) where code is not null do nothing;
  insert into fin.cost_centers (org_id, name, area_id)
  select firm, left(a.name, 80), a.id
  from core.firm_areas a
  where a.org_id = firm and a.removed_at is null
  on conflict (org_id, area_id) where area_id is not null do nothing;
  if not exists (select 1 from fin.cost_centers c where c.org_id = firm) then
    insert into fin.cost_centers (org_id, name) values (firm, 'Escritório');
  end if;
  perform private.record_audit('fin.books_opened', firm, 'firm', firm::text,
    jsonb_build_object('first_day', p_first_day));
  return jsonb_build_object('ok', true, 'first', true);
end
$$;
