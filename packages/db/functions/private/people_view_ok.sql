-- Whether a person is in a view of the list of Pessoas (parity MK-021, MK-A11, CA-093): the one rule the list and its
-- counts share, so a count always opens a list of the size it says. The funnel's four stages (the cards); every
-- person, those with a case under way and those with none, those who said they do not want the firm's marketing; and
-- the state of a client, as each row's chip says it: in default when the open books say a bill of theirs is past its
-- day (FI-082, any stage, never the value), else active with a case under way, else a former client. The caller gives
-- whether the books say so (only once the firm opened them) and how many cases are under way.
drop function if exists private.people_view_ok(text, text, int, boolean, boolean);
create or replace function private.people_view_ok(
  p_view text,
  p_stage text,
  p_open int,
  p_overdue boolean,
  p_marketing_off boolean
) returns boolean
-- No SET clause and no sub-select, so the planner inlines it into the list and its counts.
language sql immutable
as $$
  select case coalesce(p_view, 'todos')
    when 'todos' then true
    when 'em-andamento' then p_open > 0
    when 'sem-caso' then p_open = 0
    when 'sem-marketing' then p_marketing_off
    when 'clientes-ativos' then p_stage = 'client' and not p_overdue and p_open > 0
    when 'inadimplentes' then p_overdue
    when 'ex-clientes' then p_stage = 'client' and not p_overdue and p_open = 0
    else p_stage = p_view
  end
$$;
