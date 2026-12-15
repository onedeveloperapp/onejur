-- Whether a case is in a view of the list (parity CA-081, CA-082): the one rule the list and its counts share, so a
-- count always opens a list of the size it says. The open ones and, of them, those with the firm, the client or the
-- court, and those stopped; the ended ones; and the month's (in Brasília): the new ones (never a lawsuit an import
-- brought), the ones filed by the firm, and the ones ended this month (never a lawsuit an import brought already
-- ended). The first filing's day comes from the caller, never from a query here: a function with a sub-select is
-- never inlined, and the nine counts of a firm of 5,000 cases called it 45,000 times (640 ms, F9's load).
drop function if exists private.case_view_ok(text, uuid, text, text, timestamptz, timestamptz, text, timestamptz);
create or replace function private.case_view_ok(
  p_view text,
  p_stage text,
  p_origin text,
  p_opened_at timestamptz,
  p_stage_since timestamptz,
  p_holder text,
  p_stagnant_after timestamptz,
  p_filed_at timestamptz
) returns boolean
-- No SET clause and no sub-select, so the planner inlines it into the list and its counts. Every name it reads is
-- qualified.
language sql stable
as $$
  select case coalesce(p_view, 'abertos')
    when 'abertos' then p_stage not in ('closed', 'refused')
    when 'escritorio' then p_stage not in ('closed', 'refused') and p_holder = 'firm'
    when 'cliente' then p_stage not in ('closed', 'refused') and p_holder = 'client'
    when 'tribunal' then p_stage not in ('closed', 'refused') and p_holder = 'court'
    when 'parados' then p_stage not in ('closed', 'refused') and p_stagnant_after <= now()
    when 'encerrados' then p_stage in ('closed', 'refused')
    when 'novos_mes' then p_origin <> 'import' and p_opened_at >= private.month_start(0)
    when 'ajuizados_mes' then coalesce(p_filed_at >= private.month_start(0), false)
    when 'encerrados_mes' then p_stage in ('closed', 'refused') and p_stage_since >= private.month_start(0)
      and (p_origin <> 'import' or p_stage_since > p_opened_at + interval '1 minute')
    else true
  end
$$;
