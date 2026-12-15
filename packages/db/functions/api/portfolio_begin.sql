-- Begins taking the firm's whole portfolio (parity TR-057, TB-060; leaving OneJur is a right): who decides for the
-- firm (a sócio, or who manages the account in a firm with no sócio, private.decides), at aal2, never in a support
-- visit, at most portfolio_export.per_day times a day in Brasília for the firm. On the record with how many rows each
-- sheet holds and nothing of anybody; the others who decide for the firm or manage it are told on the bell, with no
-- name. Answers the export's id (the event's: the pages are read with it, by who began it, for portfolio_export.minutes),
-- the counts and how many times are left today. What the screen says in its words is answered, never raised: the day's
-- limit (with it), a firm with nothing to take, and a sheet past what a browser writes (with the limit and the sheet).
create or replace function api.portfolio_begin() returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  knobs jsonb := coalesce((select private.knobs()) -> 'portfolio_export', '{}'::jsonb);
  per_day int := greatest(coalesce((knobs ->> 'per_day')::int, 3), 1);
  most int := greatest(coalesce((knobs ->> 'most_rows')::int, 300000), 1);
  used int;
  counts jsonb;
  biggest record;
  event bigint;
  other uuid;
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
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- Two presses at once are two of the day's: the second waits until the first is on the record.
  perform pg_advisory_xact_lock(hashtextextended('portfolio:' || firm::text, 0));
  select count(*)::int into used
  from ops.audit_events e
  where e.org_id = firm and e.action = 'work.portfolio_exported'
    and e.created_at >= private.brasilia_start(private.brasilia_today());
  if used >= per_day then
    return jsonb_build_object('ok', false, 'code', 'daily_limit', 'limit', per_day);
  end if;
  counts := private.portfolio_counts(firm);
  select e.key, e.value::int as n into biggest
  from jsonb_each_text(counts) e
  order by e.value::int desc, e.key
  limit 1;
  if biggest.n < 1 then
    return jsonb_build_object('ok', false, 'code', 'empty');
  end if;
  if biggest.n > most then
    return jsonb_build_object('ok', false, 'code', 'too_many', 'limit', most, 'sheet', biggest.key);
  end if;
  event := private.record_audit('work.portfolio_exported', firm, 'firm', firm::text, jsonb_build_object('sheets', counts));
  for other in
    select m.user_id from core.memberships m
    where m.org_id = firm and m.user_id <> auth.uid() and (m.firm_function = 'socio' or m.role in ('owner', 'admin'))
  loop
    perform private.notify(other, firm, 'equipe', 'trabalho.bell.portfolio_taken',
      'portfolio:' || event::text || ':' || other::text, '{}'::jsonb, '/settings/escritorio');
  end loop;
  return jsonb_build_object('ok', true, 'export', event, 'counts', counts, 'left', per_day - used - 1);
end
$$;
