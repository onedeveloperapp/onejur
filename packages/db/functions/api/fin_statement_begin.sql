-- Who enters in the books begins a statement of an account of the firm (FI-014 to FI-016): the file's name, its SHA-256
-- (computed in the person's browser, which never sends the file itself but for a PDF) and its format; for an OFX, a
-- CSV or a spreadsheet, the days and the bank's balance the browser read, the lines following in pages; for a PDF, the
-- file sent as a document of the books (purpose books_statement, taken back after a day), which OneJur reads
-- (fin.read_statement_pdf, enqueued here). The same file twice adds nothing: a statement of it already done is
-- answered as it is, and one interrupted while its lines were sent is taken up again. On the record. Answers the
-- statement and whether it was there already.
drop function if exists api.fin_statement_begin(uuid, jsonb);
create or replace function api.fin_statement_begin(p_account uuid, p_fields jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_name text := left(btrim(regexp_replace(coalesce(p_fields ->> 'file_name', ''), '[[:cntrl:]]', '', 'g')), 200);
  v_sha text := lower(btrim(coalesce(p_fields ->> 'sha256', '')));
  v_format text := btrim(coalesce(p_fields ->> 'format', ''));
  v_starts date;
  v_ends date;
  v_balance bigint;
  v_balance_on date;
  v_file uuid;
  existing fin.statements;
  saved uuid;
begin
  if not exists (select 1 from fin.accounts a where a.id = p_account and a.org_id = firm and a.archived_at is null) then
    raise exception 'account' using errcode = '22023';
  end if;
  if v_format not in ('ofx', 'csv', 'xlsx', 'pdf') then
    raise exception 'format' using errcode = '22023';
  end if;
  if v_sha !~ '^[0-9a-f]{64}$' or v_name = '' then
    raise exception 'file' using errcode = '22023';
  end if;
  begin
    v_starts := nullif(p_fields ->> 'starts_on', '')::date;
    v_ends := nullif(p_fields ->> 'ends_on', '')::date;
    v_balance_on := nullif(p_fields ->> 'balance_on', '')::date;
    v_file := nullif(p_fields ->> 'file_id', '')::uuid;
  exception when others then
    raise exception 'fields' using errcode = '22023';
  end;
  if coalesce(p_fields ->> 'balance_cents', '') ~ '^-?[0-9]{1,13}$' and v_balance_on is not null then
    v_balance := (p_fields ->> 'balance_cents')::bigint;
  else
    v_balance_on := null;
  end if;
  if v_format = 'pdf' and (v_file is null or not exists (
    select 1 from docs.files f
    where f.id = v_file and f.org_id = firm and f.purpose = 'books_statement' and f.state in ('reserved', 'stored'))) then
    raise exception 'file' using errcode = '22023';
  end if;

  select * into existing from fin.statements s
  where s.account_id = p_account and s.file_sha256 = v_sha and s.status <> 'removed'
  for update;
  if found then
    return jsonb_build_object('id', existing.id, 'already', existing.status <> 'open' or existing.format = 'pdf');
  end if;

  insert into fin.statements (org_id, account_id, file_name, file_sha256, format, file_id, starts_on, ends_on,
                              bank_balance_cents, bank_balance_on, imported_by, pdf_state)
  values (firm, p_account, v_name, v_sha, v_format, case when v_format = 'pdf' then v_file end,
          case when v_format <> 'pdf' then v_starts end, case when v_format <> 'pdf' then v_ends end,
          case when v_format <> 'pdf' then v_balance end, case when v_format <> 'pdf' then v_balance_on end,
          auth.uid(), case when v_format = 'pdf' then 'reading' end)
  returning id into saved;
  if v_format = 'pdf' then
    perform private.enqueue('fin.read_statement_pdf', saved::text, firm);
  end if;
  perform private.record_audit('fin.statement_begun', firm, 'fin_statement', saved::text,
    jsonb_build_object('format', v_format));
  return jsonb_build_object('id', saved, 'already', false);
end
$$;
