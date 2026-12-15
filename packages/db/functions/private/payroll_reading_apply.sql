-- What OneJur read of the accountant's report becomes the open month's lines (parity TR-065), as soon as the reading is
-- done (worker.document_read_done, reading payroll): the reading's result passed the rule folha-v1 in the worker (each
-- person's name, a CPF that checks, and the four values, a value not read none, never zero). Each line is matched to the
-- Time by the CPF, else by the whole name; each value read is marked so until somebody writes over it. The lines read
-- before give way to these, and the report is kept with the month (the one before taken back). A closed month, or a
-- document that is no payroll's report, is never touched. On the trail and OneJur's work; answers how many lines came.
create or replace function private.payroll_reading_apply(p_reading uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r ai.document_reads;
  m work.payroll_months;
  line jsonb;
  v_name text;
  v_cpf text;
  v_person uuid;
  v_position int := 0;
  v_unmatched int := 0;
  v_cents jsonb;
begin
  select * into r from ai.document_reads x where x.id = p_reading and x.reading = 'payroll' and x.status = 'done';
  if r.id is null then
    return 0;
  end if;
  select * into m from work.payroll_months x where x.reading_id = r.id and x.org_id = r.org_id for update;
  if m.id is null or m.status <> 'open' then
    return 0;
  end if;
  if (r.result ->> 'isPayroll')::boolean is not true or jsonb_typeof(r.result -> 'lines') <> 'array'
     or jsonb_array_length(r.result -> 'lines') = 0 then
    return 0;
  end if;
  delete from work.payroll_lines where month_id = m.id;
  for line in select value from jsonb_array_elements(r.result -> 'lines') limit 300 loop
    v_name := nullif(btrim(regexp_replace(coalesce(line ->> 'name', ''), '\s+', ' ', 'g')), '');
    if v_name is null or char_length(v_name) not between 2 and 120 or v_name ~ '[[:cntrl:]]' then
      continue;
    end if;
    v_cpf := nullif(regexp_replace(coalesce(line ->> 'cpf', ''), '[^0-9]', '', 'g'), '');
    if v_cpf is not null and not private.cpf_ok(v_cpf) then
      v_cpf := null;
    end if;
    v_cents := coalesce(line -> 'cents', '{}'::jsonb);
    v_position := v_position + 1;
    v_person := private.payroll_person_of(m.org_id, v_cpf, v_name);
    if v_person is null then
      v_unmatched := v_unmatched + 1;
    end if;
    insert into work.payroll_lines (org_id, month_id, position, team_person_id, report_name, report_cpf,
                                    gross_cents, charges_cents, benefits_cents, net_cents, read_fields)
    select m.org_id, m.id, v_position, v_person, v_name, v_cpf, x.gross, x.charges, x.benefits, x.net,
           array_remove(array[case when x.gross is not null then 'gross' end,
                              case when x.charges is not null then 'charges' end,
                              case when x.benefits is not null then 'benefits' end,
                              case when x.net is not null then 'net' end], null)
    from (select
            case when jsonb_typeof(v_cents -> 'gross') = 'number' and (v_cents ->> 'gross')::numeric between 0 and 100000000
                 then (v_cents ->> 'gross')::numeric::bigint end as gross,
            case when jsonb_typeof(v_cents -> 'charges') = 'number' and (v_cents ->> 'charges')::numeric between 0 and 100000000
                 then (v_cents ->> 'charges')::numeric::bigint end as charges,
            case when jsonb_typeof(v_cents -> 'benefits') = 'number' and (v_cents ->> 'benefits')::numeric between 0 and 100000000
                 then (v_cents ->> 'benefits')::numeric::bigint end as benefits,
            case when jsonb_typeof(v_cents -> 'net') = 'number' and (v_cents ->> 'net')::numeric between 0 and 100000000
                 then (v_cents ->> 'net')::numeric::bigint end as net) x;
  end loop;
  if v_position = 0 then
    return 0;
  end if;
  if m.file_id is not null and m.file_id <> r.file_id then
    update docs.files set take_back_at = now() where id = m.file_id and state = 'stored';
    perform private.enqueue('docs.take_back_upload', m.file_id::text, m.org_id, '{}'::jsonb, now());
  end if;
  update work.payroll_months
  set file_id = r.file_id, read_at = now(), read_by = r.requested_by, updated_at = now()
  where id = m.id;
  perform private.record_audit('work.payroll_read', m.org_id, 'payroll_month', m.id::text,
    jsonb_build_object('lines', v_position, 'unmatched', v_unmatched));
  perform private.record_work('work.payroll_read', m.org_id, null, 'payroll_month', m.id::text);
  perform private.payroll_attention(m.id);
  return v_position;
end
$$;
