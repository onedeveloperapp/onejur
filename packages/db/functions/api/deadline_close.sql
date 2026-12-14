-- A deadline is done (the act was done) or cancelled, with why for a cancel (parity TB-046); a done one may be opened
-- again. A cancelled deadline is never counted again.
create or replace function api.deadline_close(p_deadline uuid, p_how text, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  d lawsuits.deadlines;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into d from lawsuits.deadlines x where x.id = p_deadline and x.org_id = firm for update;
  if not found then
    raise exception 'deadline_not_found' using errcode = 'P0002';
  end if;
  if p_how = 'done' then
    if d.status <> 'open' then
      raise exception 'deadline_not_open' using errcode = '22023';
    end if;
    update lawsuits.deadlines set status = 'done', done_at = now(), done_by = auth.uid(), done_reason = v_reason,
      updated_at = now() where id = d.id;
  elsif p_how = 'reopen' then
    if d.status <> 'done' then
      raise exception 'deadline_not_done' using errcode = '22023';
    end if;
    update lawsuits.deadlines set status = 'open', done_at = null, done_by = null, done_reason = null, updated_at = now()
    where id = d.id;
  elsif p_how = 'cancel' then
    if d.status in ('cancelled', 'done') then
      raise exception 'deadline_not_cancellable' using errcode = '22023';
    end if;
    if v_reason is null or char_length(v_reason) not between 4 and 500 then
      raise exception 'cancel_reason' using errcode = '22023';
    end if;
    update lawsuits.deadlines set status = 'cancelled', done_reason = v_reason, done_by = auth.uid(), done_at = now(),
      updated_at = now() where id = d.id;
  else
    raise exception 'deadline_how' using errcode = '22023';
  end if;
  perform private.deadline_lines(d.id);
  perform private.record_audit('lawsuits.deadline_closed', firm, 'deadline', d.id::text, jsonb_build_object('how', p_how));
end
$$;
