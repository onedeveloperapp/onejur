-- Whether a case in court still has no fees (FI-051, FI-078): a case filed, not a test one, of a firm whose books are
-- open, with no fees set (fin.case_finance) waits for who reads the books (fin.honorarios_faltando), which leads to the
-- case's money tab and to the firm's terms. Written again by every command that sets a case's fees and by the work
-- that writes them; the hourly check answers the same from private.attention_fin_fees_missing().
create or replace function private.finance_fees_missing(p_case uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases;
begin
  select * into c from cases.cases where id = p_case;
  if not found then
    return;
  end if;
  if c.stage = 'filed' and not c.is_test and private.finance_opened_on(c.org_id) is not null
     and not exists (select 1 from fin.case_finance f where f.case_id = c.id and f.fees_set_at is not null) then
    perform private.attention_open('fin.honorarios_faltando', c.org_id, 'case', c.id::text, c.id);
  else
    perform private.attention_close('fin.honorarios_faltando', c.org_id, 'case', c.id::text);
  end if;
end
$$;
