-- What is wrong with a bill before it is written (FI-023, FI-024, FI-028), as the field a form says it beside, or null:
-- the way of the money; the cents; the due day, between 2000 and ten years ahead; the category of the firm, not
-- archived, of the way's sort (an expense or a partner's money going out for a bill to pay, an income or a partner's
-- money coming in for one to receive), optional until the bill is paid; the cost center, the case and the client, of
-- the firm; a typed line of 47 or 48 digits and a barcode of 44 (checked by the rule in the browser); the document, a
-- file of the books of the firm; the texts within their lengths. Shared by every command that writes a bill by hand.
create or replace function private.finance_bill_problem(
  p_org uuid,
  p_direction text,
  p_cents bigint,
  p_due date,
  p_category uuid,
  p_cost_center uuid,
  p_case uuid,
  p_person uuid,
  p_typed_line text,
  p_barcode text,
  p_file uuid,
  p_counterparty text,
  p_description text
) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when p_direction is null or p_direction not in ('pay', 'receive') then 'direction'
    when p_cents is null or p_cents <= 0 or p_cents >= 100000000000000 then 'cents'
    when p_due is null or p_due < date '2000-01-01' or p_due > private.brasilia_today() + 3660 then 'due_on'
    when p_category is not null and not exists (
      select 1 from fin.categories c
      where c.id = p_category and c.org_id = p_org and c.archived_at is null
        and c.kind = any (case when p_direction = 'pay' then array['expense', 'partner_out']
                               else array['income', 'partner_in'] end)) then 'category'
    when p_cost_center is not null and not exists (
      select 1 from fin.cost_centers c where c.id = p_cost_center and c.org_id = p_org and c.archived_at is null)
      then 'cost_center'
    when p_case is not null and not exists (select 1 from cases.cases c where c.id = p_case and c.org_id = p_org)
      then 'case'
    when p_person is not null and not exists (select 1 from core.people p where p.id = p_person and p.org_id = p_org)
      then 'person'
    when (p_typed_line is not null and p_typed_line !~ '^[0-9]{47,48}$')
         or (p_barcode is not null and p_barcode !~ '^[0-9]{44}$') then 'typed_line'
    when p_file is not null and not exists (
      select 1 from docs.files f where f.id = p_file and f.org_id = p_org and f.deleted_at is null
        and f.purpose = 'books' and f.state <> 'rejected') then 'file'
    when (p_counterparty is not null and char_length(p_counterparty) > 120)
         or (p_description is not null and char_length(p_description) > 300) then 'text'
    when p_counterparty is null and p_description is null then 'counterparty'
  end
$$;
