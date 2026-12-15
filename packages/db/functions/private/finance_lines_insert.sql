-- The lines of a statement in course, a page at a time (FI-014, FI-015, FI-016): shared by the person's page of lines
-- (api.fin_statement_lines_add) and the PDF the AI read (worker.statement_pdf_read). Each line comes with its day, its
-- signed cents, its memo, the bank's id when it gives one, and two keys the rule wrote in TypeScript (`base`, the day,
-- the value and the memo's words; `key`, the base and the line's own identity: the bank's id, or how many times the
-- base came before it in the file), whose shape alone is checked here. A line the account already has (its bank's id,
-- or its key) is known and added once; one with another identity but the same base is kept as a possible repetition,
-- said and never dropped (repeat_of, the earliest such line). A line before the books' first day or after today is no
-- movement of the books and stays out, counted apart. Answers how many were added, known, repeated and left out.
create or replace function private.finance_lines_insert(p_statement uuid, p_lines jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s fin.statements;
  item jsonb;
  v_posted date;
  v_cents bigint;
  v_memo text;
  v_bank text;
  v_base text;
  v_key text;
  v_earlier uuid;
  v_saved uuid;
  v_added int := 0;
  v_known int := 0;
  v_repeated int := 0;
  v_outside int := 0;
  v_opened date;
  v_today date := private.brasilia_today();
begin
  select * into s from fin.statements x where x.id = p_statement for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_opened := private.finance_opened_on(s.org_id);
  if jsonb_typeof(p_lines) is distinct from 'array' then
    raise exception 'lines' using errcode = '22023';
  end if;
  for item in select x from jsonb_array_elements(p_lines) x loop
    begin
      v_posted := (item ->> 'posted_on')::date;
    exception when others then
      raise exception 'lines' using errcode = '22023';
    end;
    if coalesce(item ->> 'cents', '') !~ '^-?[0-9]{1,13}$' or (item ->> 'cents')::bigint = 0 then
      raise exception 'lines' using errcode = '22023';
    end if;
    v_cents := (item ->> 'cents')::bigint;
    v_memo := left(btrim(regexp_replace(coalesce(item ->> 'memo', ''), '\s+', ' ', 'g')), 300);
    v_bank := nullif(left(btrim(coalesce(item ->> 'bank_id', '')), 120), '');
    v_base := coalesce(item ->> 'base', '');
    v_key := coalesce(item ->> 'key', '');
    -- The keys' shape: the base opens with the line's day and value, and the key is the base and an identity.
    if v_posted is null or not starts_with(v_base, v_posted::text || '|' || v_cents::text || '|')
       or char_length(v_base) > 300 or not starts_with(v_key, v_base || '|')
       or char_length(v_key) not between char_length(v_base) + 2 and 400 then
      raise exception 'lines' using errcode = '22023';
    end if;
    if v_posted < coalesce(v_opened, v_posted) or v_posted > v_today then
      v_outside := v_outside + 1;
      continue;
    end if;
    if exists (select 1 from fin.statement_lines l where l.account_id = s.account_id and l.line_key = v_key)
       or (v_bank is not null and exists (
         select 1 from fin.statement_lines l where l.account_id = s.account_id and l.bank_id = v_bank)) then
      v_known := v_known + 1;
      continue;
    end if;
    select l.id into v_earlier from fin.statement_lines l
    where l.account_id = s.account_id and l.posted_on = v_posted and l.cents = v_cents
      and starts_with(l.line_key, v_base || '|')
    order by l.created_at, l.id
    limit 1;
    insert into fin.statement_lines (org_id, account_id, statement_id, bank_id, posted_on, cents, memo, line_key,
                                     repeat_of)
    values (s.org_id, s.account_id, s.id, v_bank, v_posted, v_cents, v_memo, v_key, v_earlier)
    on conflict (account_id, line_key) do nothing
    returning id into v_saved;
    if v_saved is null then
      v_known := v_known + 1;
    else
      v_added := v_added + 1;
      if v_earlier is not null then
        v_repeated := v_repeated + 1;
      end if;
    end if;
    v_saved := null;
    v_earlier := null;
  end loop;
  update fin.statements
  set lines_new = lines_new + v_added, lines_known = lines_known + v_known, lines_repeated = lines_repeated + v_repeated
  where id = s.id;
  return jsonb_build_object('added', v_added, 'known', v_known, 'repeated', v_repeated, 'outside', v_outside);
end
$$;
