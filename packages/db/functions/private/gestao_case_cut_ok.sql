-- The door of the list of /casos to a cut of the control (parity TR-054, TR-055): whether a case is in the cut, by the
-- same match the control counts with (private.gestao_cut_match), reading what the court did in the case only when the
-- cut asks for it. The list calls it only when it has a cut. The numbers of the marketing open the list with a cut too
-- (marketing-6), read from the case only when the cut names it: `closed` (opened in the days of Brasília `from` to `to`,
-- both counted, by the rule of a case closed of Resultados, private.results_case_closed), `channels` (the channel the
-- case stores, "none" for none, is one of them) and `won` (a card of the Funil became it in those days, as the board's
-- column "Caso aberto" counts it).
create or replace function private.gestao_case_cut_ok(
  p_cut jsonb,
  p_case uuid,
  p_is_test boolean,
  p_step text,
  p_step_since timestamptz,
  p_holder text
) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v record;
  k record;
begin
  if p_cut is null or p_cut = '{}'::jsonb then
    return true;
  end if;
  if p_cut ?| array['closed', 'channels', 'won'] then
    select c.org_id, c.origin, c.stage, c.opened_at, c.channel into k from cases.cases c where c.id = p_case;
    if p_cut ? 'closed'
       and not (private.results_case_closed(k.origin, k.stage)
                and k.opened_at >= private.brasilia_start((p_cut -> 'closed' ->> 'from')::date)
                and k.opened_at < private.brasilia_start((p_cut -> 'closed' ->> 'to')::date + 1)) then
      return false;
    end if;
    if p_cut ? 'channels' and not ((p_cut -> 'channels') ? coalesce(k.channel, 'none')) then
      return false;
    end if;
    if p_cut ? 'won'
       and not exists (select 1 from mkt.funnel_cards f
                       where f.case_id = p_case and f.org_id = k.org_id and f.outcome = 'won'
                         and f.closed_at >= private.brasilia_start((p_cut -> 'won' ->> 'from')::date)
                         and f.closed_at < private.brasilia_start((p_cut -> 'won' ->> 'to')::date + 1)) then
      return false;
    end if;
  end if;
  if p_cut ?| array['moved_since', 'quiet_before', 'never_read'] then
    select * into v from private.gestao_case_court(p_case);
    return private.gestao_cut_match(p_cut, p_is_test, p_step, p_step_since, p_holder, v.in_court, v.moved_on,
      v.active_on, v.never_read);
  end if;
  return private.gestao_cut_match(p_cut, p_is_test, p_step, p_step_since, p_holder, null, null, null, null);
end
$$;
