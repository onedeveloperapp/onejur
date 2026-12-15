-- Who enters in the books says, of one bill to receive, whom it reminds and how it is paid (FI-036): the client (a
-- person of the firm, OneJur's proposal confirmed, or none for the case's own), a link of payment of this bill alone
-- (only https: a boleto or a page the firm made elsewhere, never one OneJur makes), or that it is not to be reminded,
-- with why, and back. A step skipped for want of a client is forgotten once the bill has one, so it goes if its day
-- holds. The rule looks at the bill again (the trigger of its instant). On the record, with which fields changed.
create or replace function api.fin_bill_reminder_set(p_bill uuid, p_fields jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  b fin.bills;
  v_person uuid;
  v_link text := nullif(btrim(coalesce(p_fields ->> 'pay_link', '')), '');
  v_why text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'reason', ''), '\s+', ' ', 'g')), '');
begin
  select * into b from fin.bills x where x.id = p_bill and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if b.direction <> 'receive' then
    raise exception 'not_receivable' using errcode = '22023';
  end if;
  if jsonb_typeof(p_fields) is distinct from 'object' then
    raise exception 'fields' using errcode = '22023';
  end if;
  if p_fields ? 'person_id' then
    begin
      v_person := nullif(p_fields ->> 'person_id', '')::uuid;
    exception when others then
      raise exception 'person' using errcode = '22023';
    end;
    if v_person is not null and not exists (select 1 from core.people p where p.id = v_person and p.org_id = firm) then
      raise exception 'person' using errcode = '22023';
    end if;
    update fin.bills set person_id = v_person, updated_at = now() where id = b.id;
    delete from ops.outbound_notices r
    where r.kind = 'fin.bill_reminder' and r.subject_type = 'fin_bill' and r.subject_id = b.id::text
      and r.state = 'skipped' and r.reason = 'no_client';
  end if;
  if p_fields ? 'pay_link' then
    if v_link is not null and (v_link !~ '^https://[^[:space:]]+$' or char_length(v_link) not between 12 and 308) then
      raise exception 'pay_link' using errcode = '22023';
    end if;
    update fin.bills set pay_link = v_link, updated_at = now() where id = b.id;
  end if;
  if p_fields ? 'remind' then
    if (p_fields ->> 'remind')::boolean then
      update fin.bills set remind_off_at = null, remind_off_reason = null, remind_off_by = null, updated_at = now()
      where id = b.id;
    else
      if v_why is null or char_length(v_why) not between 3 and 300 then
        raise exception 'reason' using errcode = '22023';
      end if;
      update fin.bills set remind_off_at = now(), remind_off_reason = v_why, remind_off_by = auth.uid(),
                           updated_at = now()
      where id = b.id;
    end if;
  end if;
  perform private.finance_bill_attention(b.id);
  perform private.record_audit('fin.bill_reminder_set', firm, 'fin_bill', b.id::text,
    jsonb_build_object('fields', (select jsonb_agg(k order by k) from jsonb_object_keys(p_fields) k)));
end
$$;
