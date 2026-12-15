-- Who enters in the books records the invoice the firm issued for a fee received (FI-073): its number, the day it was
-- issued, and, as read by OneJur from its PDF or photo and checked by the person, its value, its taker and its code of
-- verification; the file kept with it, held by its foreign key. Recorded again, it is replaced. Only a fee received
-- (an income of the categories of fees, not cancelled). OneJur issues no invoice and keeps no certificate. On the record
-- with the entry, never what the invoice says.
drop function if exists api.fin_invoice_record(uuid, jsonb);
create or replace function api.fin_invoice_record(p_entry uuid, p_fields jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  e fin.entries;
  v_number text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'number', ''), '\s+', ' ', 'g')), '');
  v_taker text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'taker', ''), '\s+', ' ', 'g')), '');
  v_code text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'code', ''), '\s+', ' ', 'g')), '');
  v_day date;
  v_cents bigint;
  v_file uuid;
begin
  begin
    v_day := nullif(p_fields ->> 'issued_on', '')::date;
    v_file := nullif(p_fields ->> 'file_id', '')::uuid;
  exception when others then
    raise exception 'fields' using errcode = '22023';
  end;
  select x.* into e from fin.entries x
  join fin.categories c on c.id = x.category_id
  where x.id = p_entry and x.org_id = firm and x.cancelled_at is null and x.kind = 'income'
    and c.code in ('receita.contratuais', 'receita.exito', 'receita.sucumbencia')
  for update of x;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_number is null or char_length(v_number) > 40 then
    raise exception 'invoice_number' using errcode = '22023';
  end if;
  if v_day is null or v_day > private.brasilia_today() or v_day < e.occurred_on - 400 then
    raise exception 'invoice_day' using errcode = '22023';
  end if;
  if coalesce(p_fields ->> 'cents', '') <> '' then
    if (p_fields ->> 'cents') !~ '^[0-9]{1,13}$' or (p_fields ->> 'cents')::bigint = 0 then
      raise exception 'cents' using errcode = '22023';
    end if;
    v_cents := (p_fields ->> 'cents')::bigint;
  end if;
  if (v_taker is not null and char_length(v_taker) not between 2 and 160)
     or (v_code is not null and char_length(v_code) not between 2 and 80) then
    raise exception 'text' using errcode = '22023';
  end if;
  if v_file is not null and not exists (
    select 1 from docs.files f where f.id = v_file and f.org_id = firm and f.deleted_at is null) then
    raise exception 'file' using errcode = '22023';
  end if;
  insert into fin.invoices (org_id, entry_id, number, issued_on, cents, taker, verification_code, file_id, recorded_by)
  values (firm, e.id, v_number, v_day, v_cents, v_taker, v_code, v_file, auth.uid())
  on conflict (entry_id) do update
  set number = excluded.number, issued_on = excluded.issued_on, cents = excluded.cents, taker = excluded.taker,
      verification_code = excluded.verification_code, file_id = coalesce(excluded.file_id, fin.invoices.file_id),
      recorded_by = excluded.recorded_by, recorded_at = now();
  if v_file is not null then
    update docs.files set take_back_at = null where id = v_file and take_back_at is not null;
  end if;
  perform private.record_audit('fin.invoice_recorded', firm, 'fin_entry', e.id::text,
    jsonb_build_object('file', v_file is not null));
end
$$;
